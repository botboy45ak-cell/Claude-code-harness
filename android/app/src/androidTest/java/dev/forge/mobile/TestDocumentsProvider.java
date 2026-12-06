package dev.forge.mobile;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import java.io.*;
import java.nio.file.*;

/** Small real ContentProvider for exercising SAF against opaque document IDs in instrumentation. */
public final class TestDocumentsProvider extends ContentProvider {

  static final String AUTHORITY = "dev.forge.mobile.test.documents";
  static final Uri TREE = Uri.parse("content://" + AUTHORITY + "/tree/root");
  private File root;

  @Override
  public boolean onCreate() {
    try {
      root = new File(
        getContext().getCacheDir(),
        "test-documents"
      ).getCanonicalFile();
      return root.isDirectory() || root.mkdirs();
    } catch (IOException error) {
      return false;
    }
  }

  private File file(String id) throws IOException {
    if (!id.equals("root") && !id.startsWith("root/")) throw new IOException(
      "Invalid document ID"
    );
    File file = id.equals("root")
      ? root
      : new File(root, id.substring(5)).getCanonicalFile();
    if (
      !file.toPath().startsWith(root.getCanonicalFile().toPath())
    ) throw new IOException("Traversal");
    return file;
  }

  private String id(File file) {
    return file.equals(root)
      ? "root"
      : "root/" + root.toPath().relativize(file.toPath());
  }

  private Object column(File file, String name) {
    if (name.equals(DocumentsContract.Document.COLUMN_DOCUMENT_ID)) return id(
      file
    );
    if (
      name.equals(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
    ) return file.getName();
    if (
      name.equals(DocumentsContract.Document.COLUMN_MIME_TYPE)
    ) return file.isDirectory()
      ? DocumentsContract.Document.MIME_TYPE_DIR
      : "application/octet-stream";
    if (
      name.equals(DocumentsContract.Document.COLUMN_SIZE)
    ) return file.length();
    if (name.equals(DocumentsContract.Document.COLUMN_FLAGS)) return (
      DocumentsContract.Document.FLAG_SUPPORTS_WRITE |
      (file.isDirectory()
        ? DocumentsContract.Document.FLAG_DIR_SUPPORTS_CREATE
        : 0)
    );
    return null;
  }

  @Override
  public Cursor query(
    Uri uri,
    String[] projection,
    String selection,
    String[] args,
    String order
  ) {
    if (projection == null) projection = new String[] {
      DocumentsContract.Document.COLUMN_DOCUMENT_ID,
      DocumentsContract.Document.COLUMN_DISPLAY_NAME,
      DocumentsContract.Document.COLUMN_MIME_TYPE,
    };
    MatrixCursor cursor = new MatrixCursor(projection);
    try {
      File file = file(DocumentsContract.getDocumentId(uri));
      File[] files = "children".equals(uri.getLastPathSegment())
        ? file.listFiles()
        : new File[] { file };
      if (files != null) for (File child : files) {
        if (!child.exists()) continue;
        Object[] row = new Object[projection.length];
        for (int i = 0; i < projection.length; i++) row[i] = column(
          child,
          projection[i]
        );
        cursor.addRow(row);
      }
      return cursor;
    } catch (Exception error) {
      throw new IllegalArgumentException(error);
    }
  }

  @Override
  public Bundle call(String method, String arg, Bundle extras) {
    try {
      Bundle result = new Bundle();
      if (method.equals("reset")) {
        File[] files = root.listFiles();
        if (files != null) for (File file : files) remove(file);
      } else if (method.equals("seed")) {
        File file = file("root/" + extras.getString("path"));
        if (
          !file.getParentFile().isDirectory() && !file.getParentFile().mkdirs()
        ) throw new IOException("Cannot make seed directory");
        Files.write(file.toPath(), extras.getByteArray("bytes"));
      } else if (method.equals("read")) {
        File file = file("root/" + extras.getString("path"));
        result.putByteArray(
          "bytes",
          file.exists() ? Files.readAllBytes(file.toPath()) : null
        );
      } else if (method.equals("android:createDocument")) {
        Uri parent = extras.getParcelable("uri");
        String name = extras.getString(
          DocumentsContract.Document.COLUMN_DISPLAY_NAME
        );
        if (
          name == null || name.contains("/") || name.equals("..")
        ) throw new IOException("Invalid name");
        File file = new File(
          file(DocumentsContract.getDocumentId(parent)),
          name
        );
        if (file.exists()) throw new IOException("Already exists");
        if (
          DocumentsContract.Document.MIME_TYPE_DIR.equals(
            extras.getString(DocumentsContract.Document.COLUMN_MIME_TYPE)
          )
        ) {
          if (!file.mkdir()) throw new IOException("Cannot create directory");
        } else if (!file.createNewFile()) throw new IOException(
          "Cannot create file"
        );
        result.putParcelable(
          "uri",
          DocumentsContract.buildDocumentUri(AUTHORITY, id(file))
        );
      } else throw new IOException("Unexpected provider method: " + method);
      return result;
    } catch (Exception error) {
      throw new IllegalArgumentException(error);
    }
  }

  private static void remove(File file) {
    File[] children = file.listFiles();
    if (children != null) for (File child : children) remove(child);
    file.delete();
  }

  @Override
  public ParcelFileDescriptor openFile(
    Uri uri,
    String mode
  ) throws FileNotFoundException {
    try {
      return ParcelFileDescriptor.open(
        file(DocumentsContract.getDocumentId(uri)),
        ParcelFileDescriptor.parseMode(mode)
      );
    } catch (IOException error) {
      throw new FileNotFoundException(error.getMessage());
    }
  }

  @Override
  public String getType(Uri uri) {
    return "application/octet-stream";
  }

  @Override
  public Uri insert(Uri uri, ContentValues values) {
    throw new UnsupportedOperationException();
  }

  @Override
  public int update(Uri uri, ContentValues values, String s, String[] args) {
    throw new UnsupportedOperationException();
  }

  @Override
  public int delete(Uri uri, String s, String[] args) {
    throw new UnsupportedOperationException();
  }
}
