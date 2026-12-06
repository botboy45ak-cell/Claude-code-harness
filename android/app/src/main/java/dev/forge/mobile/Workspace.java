package dev.forge.mobile;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;
import org.json.*;

final class Workspace {

  static final int LIMIT = 512 * 1024;
  final File projects;
  File root;

  Workspace(File appFiles) throws Exception {
    projects = new File(appFiles, "projects").getCanonicalFile();
    root = new File(projects, "welcome");
    if (!root.exists() && !root.mkdirs()) throw new IOException(
      "Cannot create project storage."
    );
    if (!new File(root, "README.md").exists()) write(
      "README.md",
      "# Made on your phone\n\nThis project lives on this Android device.\nConnect an API provider, ask for a change, and review it before saving.\n\nUse Device tools to import or export a project ZIP.\nTermux execution is optional and runs a separate project snapshot.\n"
    );
  }

  static boolean hidden(String name) {
    return (
      Arrays.asList(
        ".git",
        ".forge",
        ".ssh",
        ".config",
        ".claude",
        ".codex",
        ".gemini",
        ".aws",
        ".azure",
        ".gnupg",
        ".kube",
        ".npmrc",
        ".netrc",
        ".pypirc",
        ".git-credentials",
        "id_rsa",
        "id_ed25519",
        "node_modules",
        "dist",
        "build",
        ".venv"
      ).contains(name) ||
      name.equals(".env") ||
      name.startsWith(".env.") ||
      name.endsWith(".pem") ||
      name.endsWith(".key")
    );
  }

  File safe(String name) throws Exception {
    if (
      name == null || name.indexOf('\0') >= 0 || name.indexOf('\\') >= 0
    ) throw new J.ApiError(400, "Invalid file path.");
    Path base = root.toPath().toAbsolutePath().normalize();
    Path target = base.resolve(name).normalize();
    if (target.getNameCount() - base.getNameCount() > 32) throw new J.ApiError(
      400,
      "Project paths are limited to 32 levels."
    );
    if (!target.startsWith(base)) throw new J.ApiError(
      403,
      "Path must remain inside the project."
    );
    Path current = base;
    for (Path part : base.relativize(target)) {
      if (hidden(part.toString())) throw new J.ApiError(
        403,
        "Credential files and protected directories are excluded."
      );
      current = current.resolve(part);
      if (Files.isSymbolicLink(current)) throw new J.ApiError(
        403,
        "Symbolic links are excluded."
      );
    }
    return target.toFile();
  }

  String read(String name) throws Exception {
    File file = safe(name);
    if (!file.isFile()) throw new J.ApiError(404, "File not found.");
    String lower = file.getName().toLowerCase(java.util.Locale.ROOT);
    if (
      lower.matches(
        ".*\\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|7z|rar|woff2?|ttf|otf|mp[34]|wav|ogg|webm|apk|dex|so|exe|dll|docx?|xlsx?|pptx?)$"
      )
    ) throw new J.ApiError(
      400,
      "Binary/document asset: original bytes are preserved, not converted to text."
    );
    byte[] bytes = bounded(new FileInputStream(file), LIMIT);
    for (byte b : bytes)
      if (b == 0) throw new J.ApiError(400, "Binary files cannot be edited.");
    try {
      return StandardCharsets.UTF_8.newDecoder()
        .onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
        .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT)
        .decode(java.nio.ByteBuffer.wrap(bytes))
        .toString();
    } catch (java.nio.charset.CharacterCodingException error) {
      throw new J.ApiError(
        400,
        "This is not UTF-8 text. The original bytes are preserved; use an appropriate external editor."
      );
    }
  }

  JSONObject view(String name) throws Exception {
    File file = safe(name);
    if (!file.isFile()) throw new J.ApiError(404, "File not found.");
    try {
      return J.obj(
        "path",
        name,
        "content",
        read(name),
        "binary",
        false,
        "size",
        file.length()
      );
    } catch (J.ApiError error) {
      if (error.status != 400) throw error;
      return J.obj(
        "path",
        name,
        "content",
        "",
        "binary",
        true,
        "size",
        file.length(),
        "notice",
        error.getMessage()
      );
    }
  }

  String original(String name) throws Exception {
    File f = safe(name);
    return f.exists() ? read(name) : null;
  }

  void write(String name, String content) throws Exception {
    File file = safe(name);
    if (
      file.equals(root) ||
      content.getBytes(StandardCharsets.UTF_8).length > LIMIT
    ) throw new J.ApiError(400, "A text file under 512 KB is required.");
    File parent = file.getParentFile();
    if (!parent.exists() && !parent.mkdirs()) throw new IOException(
      "Cannot create folders."
    );
    File temporary = File.createTempFile(".forge-", ".tmp", parent);
    try {
      Files.write(temporary.toPath(), content.getBytes(StandardCharsets.UTF_8));
      safe(name);
      Files.move(
        temporary.toPath(),
        file.toPath(),
        StandardCopyOption.REPLACE_EXISTING,
        StandardCopyOption.ATOMIC_MOVE
      );
    } finally {
      temporary.delete();
    }
  }

  JSONArray list() throws Exception {
    return list(root, "", 0, new int[] { 1500 });
  }

  private JSONArray list(
    File directory,
    String prefix,
    int depth,
    int[] budget
  ) throws Exception {
    JSONArray result = new JSONArray();
    File[] entries = directory.listFiles();
    if (entries == null) return result;
    Arrays.sort(
      entries,
      Comparator.comparing((File f) -> !f.isDirectory()).thenComparing(
        File::getName
      )
    );
    for (File f : entries) {
      if (budget[0] <= 0) break;
      if (hidden(f.getName()) || Files.isSymbolicLink(f.toPath())) continue;
      budget[0]--;
      String name = prefix + f.getName();
      JSONObject item = J.obj(
        "name",
        f.getName(),
        "path",
        name,
        "type",
        f.isDirectory() ? "directory" : "file"
      );
      if (f.isDirectory()) item.put(
        "children",
        depth < 5 ? list(f, name + "/", depth + 1, budget) : new JSONArray()
      );
      result.put(item);
      if (result.length() >= 200) break;
    }
    return result;
  }

  void select(String value) throws Exception {
    File next = new File(value).getCanonicalFile();
    if (
      !next.toPath().startsWith(projects.toPath()) || next.equals(projects)
    ) throw new J.ApiError(400, "Choose a project inside " + projects);
    if (!next.exists() && !next.mkdirs()) throw new IOException(
      "Cannot create project folder."
    );
    if (!next.isDirectory()) throw new J.ApiError(400, "Choose a folder.");
    for (Path part : projects.toPath().relativize(next.toPath()))
      if (hidden(part.toString())) throw new J.ApiError(
        403,
        "Protected project path."
      );
    root = next;
  }

  JSONObject snapshot() throws Exception {
    JSONObject result = new JSONObject();
    collect(list(), result);
    if (
      result.toString().getBytes(StandardCharsets.UTF_8).length > 160 * 1024
    ) throw new J.ApiError(
      400,
      "Termux snapshots are limited to 160 KB of text in this version. Use a smaller project."
    );
    return result;
  }

  private void collect(JSONArray nodes, JSONObject result) throws Exception {
    for (int i = 0; i < nodes.length(); i++) {
      JSONObject node = nodes.getJSONObject(i);
      if (node.getString("type").equals("directory")) collect(
        node.getJSONArray("children"),
        result
      );
      else {
        try {
          result.put(node.getString("path"), read(node.getString("path")));
        } catch (J.ApiError e) {
          if (e.status != 400) throw e;
        }
      }
    }
  }

  void exportZip(OutputStream stream) throws Exception {
    try (ZipOutputStream zip = new ZipOutputStream(stream)) {
      zipFiles(root, "", zip);
    }
  }

  private void zipFiles(
    File dir,
    String prefix,
    ZipOutputStream zip
  ) throws Exception {
    File[] entries = dir.listFiles();
    if (entries == null) return;
    for (File f : entries) {
      if (hidden(f.getName()) || Files.isSymbolicLink(f.toPath())) continue;
      if (f.isDirectory()) zipFiles(f, prefix + f.getName() + "/", zip);
      else {
        zip.putNextEntry(new ZipEntry(prefix + f.getName()));
        Files.copy(f.toPath(), zip);
        zip.closeEntry();
      }
    }
  }

  void importZip(InputStream stream) throws Exception {
    File previous = root;
    File imported = new File(projects, "import-" + System.currentTimeMillis());
    if (!imported.mkdirs()) throw new IOException(
      "Cannot create import folder."
    );
    root = imported;
    try (ZipInputStream zip = new ZipInputStream(stream)) {
      ZipEntry entry;
      int total = 0,
        count = 0;
      while ((entry = zip.getNextEntry()) != null) {
        if (++count > PhoneProjects.MAX_FILES) throw new IOException(
          "ZIP contains too many entries."
        );
        if (entry.isDirectory()) continue;
        File file = safe(entry.getName());
        byte[] bytes = readEntry(zip, PhoneProjects.MAX_FILE);
        total += bytes.length;
        if (total > PhoneProjects.MAX_TOTAL) throw new IOException(
          "ZIP exceeds the 256 MB import limit."
        );
        File parent = file.getParentFile();
        if (!parent.exists() && !parent.mkdirs()) throw new IOException(
          "Cannot create imported folder."
        );
        Files.write(file.toPath(), bytes);
      }
    } catch (Exception e) {
      root = previous;
      deleteTree(imported);
      throw e;
    }
  }

  static byte[] bounded(InputStream input, int maximum) throws Exception {
    try (InputStream in = input) {
      return readEntry(in, maximum);
    }
  }

  static byte[] readEntry(InputStream in, int maximum) throws Exception {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    byte[] buffer = new byte[8192];
    int n;
    while ((n = in.read(buffer)) != -1) {
      if (out.size() + n > maximum) throw new J.ApiError(
        400,
        "File or response exceeds the size limit."
      );
      out.write(buffer, 0, n);
    }
    return out.toByteArray();
  }

  static void deleteTree(File file) {
    File[] children = file.listFiles();
    if (children != null) for (File child : children) deleteTree(child);
    file.delete();
  }
}
