package dev.forge.mobile;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import org.json.*;

/** SAF working copies. Explicit, optimistic sync; never silently overwrites a phone edit. */
final class PhoneProjects {

  static final int MAX_FILE = 16 * 1024 * 1024;
  static final long MAX_TOTAL = 256L * 1024 * 1024;
  static final int MAX_FILES = 5000;
  final ContentResolver resolver;
  final File links;

  PhoneProjects(Context context) throws Exception {
    resolver = context.getContentResolver();
    links = new File(context.getFilesDir(), "phone-projects");
    if (!links.isDirectory() && !links.mkdirs()) throw new IOException(
      "Cannot create folder-link storage."
    );
  }

  private File record(Workspace workspace) throws Exception {
    return new File(
      links,
      hash(
        workspace.root
          .getCanonicalPath()
          .getBytes(java.nio.charset.StandardCharsets.UTF_8)
      ) + ".json"
    );
  }

  private JSONObject load(Workspace workspace) throws Exception {
    File file = record(workspace);
    return file.exists()
      ? new JSONObject(
          new String(
            Files.readAllBytes(file.toPath()),
            java.nio.charset.StandardCharsets.UTF_8
          )
        )
      : null;
  }

  private void save(Workspace workspace, JSONObject value) throws Exception {
    File target = record(workspace),
      temp = File.createTempFile("link-", ".tmp", links);
    try {
      Files.write(
        temp.toPath(),
        value.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)
      );
      Files.move(
        temp.toPath(),
        target.toPath(),
        StandardCopyOption.REPLACE_EXISTING,
        StandardCopyOption.ATOMIC_MOVE
      );
    } finally {
      temp.delete();
    }
  }

  JSONObject status(Workspace workspace) throws Exception {
    JSONObject value = load(workspace);
    return J.obj(
      "linked",
      value != null,
      "uri",
      value == null ? "" : value.getString("tree"),
      "mode",
      "explicit-sync",
      "shell",
      "Android sh / toybox",
      "node",
      false,
      "python",
      false,
      "git",
      false
    );
  }

  private Map<String, Uri> scan(Uri tree) throws Exception {
    Map<String, Uri> files = new LinkedHashMap<>();
    walk(
      tree,
      DocumentsContract.getTreeDocumentId(tree),
      "",
      files,
      0,
      new int[] { 0 }
    );
    return files;
  }

  private void walk(
    Uri tree,
    String id,
    String prefix,
    Map<String, Uri> files,
    int depth,
    int[] count
  ) throws Exception {
    if (depth > 32) throw new IOException(
      "Folder exceeds 32 directory levels."
    );
    Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, id);
    String[] columns = {
      DocumentsContract.Document.COLUMN_DOCUMENT_ID,
      DocumentsContract.Document.COLUMN_DISPLAY_NAME,
      DocumentsContract.Document.COLUMN_MIME_TYPE,
    };
    try (Cursor cursor = resolver.query(children, columns, null, null, null)) {
      if (cursor == null) throw new IOException(
        "Cannot read the selected folder. Grant access again."
      );
      while (cursor.moveToNext()) {
        if (++count[0] > MAX_FILES) throw new IOException(
          "Folder exceeds 5,000 entries. Choose a smaller project."
        );
        String name = cursor.getString(1),
          childId = cursor.getString(0);
        validateName(name);
        if (Workspace.hidden(name)) continue;
        String path = prefix + name;
        if (
          DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(2))
        ) walk(tree, childId, path + "/", files, depth + 1, count);
        else if (
          files.put(
            path,
            DocumentsContract.buildDocumentUriUsingTree(tree, childId)
          ) != null
        ) throw new IOException("Duplicate document name: " + path);
      }
    }
  }

  static void validateName(String name) throws IOException {
    if (
      name == null ||
      name.isEmpty() ||
      name.equals(".") ||
      name.equals("..") ||
      name.contains("/") ||
      name.contains("\\") ||
      name.indexOf('\0') >= 0
    ) throw new IOException("Unsafe document name.");
  }

  private byte[] read(Uri uri) throws Exception {
    InputStream input = resolver.openInputStream(uri);
    if (input == null) throw new IOException("Cannot read document.");
    return Workspace.bounded(input, MAX_FILE);
  }

  static String hash(byte[] bytes) throws Exception {
    byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
    StringBuilder result = new StringBuilder();
    for (byte value : digest)
      result.append(String.format(java.util.Locale.ROOT, "%02x", value & 255));
    return result.toString();
  }

  void open(Workspace workspace, Uri tree) throws Exception {
    File previous = workspace.root;
    File imported = new File(workspace.projects, "phone-" + UUID.randomUUID());
    if (!imported.mkdirs()) throw new IOException(
      "Cannot create working copy."
    );
    workspace.root = imported;
    try {
      JSONObject baseline = new JSONObject();
      long total = 0;
      for (Map.Entry<String, Uri> entry : scan(tree).entrySet()) {
        byte[] bytes = read(entry.getValue());
        if ((total += bytes.length) > MAX_TOTAL) throw new IOException(
          "Project exceeds 256 MB."
        );
        File file = workspace.safe(entry.getKey());
        if (
          !file.getParentFile().isDirectory() && !file.getParentFile().mkdirs()
        ) throw new IOException("Cannot create project directory.");
        Files.write(file.toPath(), bytes);
        baseline.put(entry.getKey(), hash(bytes));
      }
      save(workspace, J.obj("tree", tree.toString(), "baseline", baseline));
    } catch (Exception error) {
      workspace.root = previous;
      Workspace.deleteTree(imported);
      throw error;
    }
  }

  JSONObject sync(Workspace workspace) throws Exception {
    JSONObject link = load(workspace);
    if (link == null) throw new IOException("Open a phone folder first.");
    Uri tree = Uri.parse(link.getString("tree"));
    JSONObject baseline = link.getJSONObject("baseline");
    Map<String, Uri> remote = scan(tree);
    Map<String, File> local = new LinkedHashMap<>();
    collect(workspace.root, "", local, 0, new long[] { 0 });
    List<String> changed = new ArrayList<>();
    // Preflight every planned write before modifying the provider. No deletes.
    for (Map.Entry<String, File> entry : local.entrySet()) {
      String name = entry.getKey(),
        current = hash(Files.readAllBytes(entry.getValue().toPath()));
      if (current.equals(baseline.optString(name))) continue;
      String remoteHash = remote.containsKey(name)
        ? hash(read(remote.get(name)))
        : null;
      if (
        baseline.has(name)
          ? !baseline.getString(name).equals(remoteHash)
          : remoteHash != null
      ) throw new J.ApiError(
        409,
        "Phone-folder conflict: " +
          name +
          ". No planned writes started. Export a backup and reopen the folder to reconcile."
      );
      changed.add(name);
    }
    int written = 0;
    try {
      for (String name : changed) {
        Uri target = remote.get(name);
        String expected = baseline.has(name) ? baseline.getString(name) : null;
        // Recheck immediately before writing; document providers do not offer CAS.
        Map<String, Uri> latest = scan(tree);
        target = latest.get(name);
        String current = target == null ? null : hash(read(target));
        if (!Objects.equals(expected, current)) throw new IOException(
          "Phone file changed during sync: " + name
        );
        if (target == null) target = create(tree, name);
        byte[] bytes = Files.readAllBytes(local.get(name).toPath());
        try (OutputStream output = resolver.openOutputStream(target, "wt")) {
          if (output == null) throw new IOException(
            "Provider denied writing " + name
          );
          output.write(bytes);
        }
        if (!Arrays.equals(bytes, read(target))) throw new IOException(
          "Provider verification failed: " + name
        );
        baseline.put(name, hash(bytes));
        save(workspace, link);
        written++;
      }
    } catch (Exception error) {
      throw new IOException(
        "Sync stopped after " +
          written +
          " verified writes. Providers are not transactional; inspect the phone folder and export a backup. " +
          error.getMessage(),
        error
      );
    }
    return J.obj(
      "written",
      written,
      "message",
      written +
        " files synced. Phone-only changes and deletions were left untouched."
    );
  }

  private Uri create(Uri tree, String path) throws Exception {
    Uri parent = DocumentsContract.buildDocumentUriUsingTree(
      tree,
      DocumentsContract.getTreeDocumentId(tree)
    );
    String[] parts = path.split("/");
    for (int i = 0; i < parts.length; i++) {
      Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(
        tree,
        DocumentsContract.getDocumentId(parent)
      );
      Uri found = null;
      try (
        Cursor cursor = resolver.query(
          children,
          new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
          },
          null,
          null,
          null
        )
      ) {
        if (cursor == null) throw new IOException(
          "Cannot inspect destination."
        );
        while (cursor.moveToNext())
          if (parts[i].equals(cursor.getString(1))) {
            if (
              i == parts.length - 1 ||
              !DocumentsContract.Document.MIME_TYPE_DIR.equals(
                cursor.getString(2)
              )
            ) throw new IOException(
              "Destination appeared or is not a directory: " + path
            );
            found = DocumentsContract.buildDocumentUriUsingTree(
              tree,
              cursor.getString(0)
            );
          }
      }
      if (found == null) found = DocumentsContract.createDocument(
        resolver,
        parent,
        i == parts.length - 1
          ? "application/octet-stream"
          : DocumentsContract.Document.MIME_TYPE_DIR,
        parts[i]
      );
      if (found == null) throw new IOException(
        "Provider cannot create " + path
      );
      try (
        Cursor cursor = resolver.query(
          found,
          new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME },
          null,
          null,
          null
        )
      ) {
        if (
          cursor == null ||
          !cursor.moveToFirst() ||
          !parts[i].equals(cursor.getString(0))
        ) throw new IOException(
          "Provider renamed a destination during sync. Inspect the phone folder: " +
            path
        );
      }
      parent = found;
    }
    return parent;
  }

  static void collect(
    File directory,
    String prefix,
    Map<String, File> result,
    int depth,
    long[] total
  ) throws Exception {
    if (depth > 32) throw new IOException(
      "Project exceeds 32 directory levels."
    );
    File[] files = directory.listFiles();
    if (files == null) throw new IOException("Cannot list project directory.");
    for (File file : files) {
      if (
        Workspace.hidden(file.getName()) || Files.isSymbolicLink(file.toPath())
      ) continue;
      if (file.isDirectory()) collect(
        file,
        prefix + file.getName() + "/",
        result,
        depth + 1,
        total
      );
      else if (file.isFile()) {
        if (
          file.length() > MAX_FILE ||
          (total[0] += file.length()) > MAX_TOTAL ||
          result.size() >= MAX_FILES
        ) throw new IOException(
          "Project exceeds the 16 MB/file, 256 MB/project or 5,000-file limit."
        );
        result.put(prefix + file.getName(), file);
      }
    }
  }
}
