package dev.forge.mobile;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.*;

public final class MainActivity extends Activity {

  private WebView web;
  private String attachmentProject;
  private final ExecutorService io = Executors.newSingleThreadExecutor();
  private static final String ORIGIN = "https://appassets.androidplatform.net";

  @Override
  public void onCreate(Bundle saved) {
    super.onCreate(saved);
    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
    web = new WebView(this);
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setSupportMultipleWindows(false);
    settings.setMediaPlaybackRequiresUserGesture(true);
    web.addJavascriptInterface(new NativeBridge(), "ForgeAndroid");
    web.setWebViewClient(
      new WebViewClient() {
        @Override
        public WebResourceResponse shouldInterceptRequest(
          WebView view,
          WebResourceRequest request
        ) {
          Uri uri = request.getUrl();
          if (
            !"https".equals(uri.getScheme()) ||
            !"appassets.androidplatform.net".equals(uri.getHost())
          ) return denied();
          String name = uri.getPath();
          if (name == null || name.equals("/")) name = "/index.html";
          if (name.contains("..") || name.contains("\\")) return denied();
          String mime = name.endsWith(".js")
            ? "application/javascript"
            : name.endsWith(".css")
              ? "text/css"
              : name.endsWith(".svg")
                ? "image/svg+xml"
                : name.endsWith(".woff2")
                  ? "font/woff2"
                  : name.endsWith(".woff")
                    ? "font/woff"
                    : "text/html";
          try {
            java.util.Map<String, String> headers = new java.util.HashMap<>();
            headers.put(
              "Content-Security-Policy",
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
            );
            headers.put("X-Content-Type-Options", "nosniff");
            return new WebResourceResponse(
              mime,
              "UTF-8",
              200,
              "OK",
              headers,
              getAssets().open("web" + name)
            );
          } catch (IOException e) {
            return denied();
          }
        }

        @Override
        public boolean shouldOverrideUrlLoading(
          WebView view,
          WebResourceRequest request
        ) {
          Uri uri = request.getUrl();
          if (
            "https".equals(uri.getScheme()) &&
            "appassets.androidplatform.net".equals(uri.getHost())
          ) return false;
          if ("https".equals(uri.getScheme())) {
            try {
              startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {}
          }
          return true;
        }

        @Override
        public void onReceivedSslError(
          WebView view,
          android.webkit.SslErrorHandler handler,
          android.net.http.SslError error
        ) {
          handler.cancel();
        }
      }
    );
    android.widget.FrameLayout container = new android.widget.FrameLayout(this);
    container.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
    if (Build.VERSION.SDK_INT >= 30) container.setOnApplyWindowInsetsListener(
      (view, insets) -> {
        android.graphics.Insets safe = insets.getInsets(
          android.view.WindowInsets.Type.systemBars() |
            android.view.WindowInsets.Type.ime()
        );
        view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
        return insets;
      }
    );
    else container.setFitsSystemWindows(true);
    setContentView(container);
    container.requestApplyInsets();
    web.loadUrl(ORIGIN + "/index.html");
    if (
      Build.VERSION.SDK_INT >= 33 &&
      checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
        PackageManager.PERMISSION_GRANTED
    ) requestPermissions(
      new String[] { Manifest.permission.POST_NOTIFICATIONS },
      40
    );
  }

  private WebResourceResponse denied() {
    return new WebResourceResponse(
      "text/plain",
      "UTF-8",
      404,
      "Not found",
      java.util.Collections.emptyMap(),
      new ByteArrayInputStream(new byte[0])
    );
  }

  private void respond(String id, int status, Object body) {
    String script =
      "window.__forgeResolve(" +
      JSONObject.quote(id) +
      "," +
      J.obj("status", status, "body", body).toString() +
      ")";
    if (web != null) web.post(() -> {
      if (web != null) web.evaluateJavascript(script, null);
    });
  }

  private final class NativeBridge {

    @JavascriptInterface
    public void request(String id, String path, String method, String raw) {
      if (
        path == null ||
        path.length() > 5000 ||
        raw == null ||
        raw.length() > 2 * 1024 * 1024 ||
        !java.util.Arrays.asList("GET", "POST", "DELETE").contains(method)
      ) {
        respond(id, 400, J.obj("error", "Invalid native request."));
        return;
      }
      io.execute(() -> {
        try {
          JSONObject body = new JSONObject(raw);
          ForgeEngine engine = ForgeEngine.get(MainActivity.this);
          if (path.equals("/api/attachments") && method.equals("GET")) {
            synchronized (engine) {
              respond(
                id,
                200,
                new ChatAttachments(MainActivity.this, engine.workspace).list()
              );
            }
            return;
          }
          if (path.startsWith("/api/attachments/") && method.equals("DELETE")) {
            synchronized (engine) {
              if (engine.busy()) throw new J.ApiError(
                409,
                "Stop the active task first."
              );
              new ChatAttachments(MainActivity.this, engine.workspace).remove(
                path.substring("/api/attachments/".length())
              );
              respond(id, 200, J.obj("ok", true));
            }
            return;
          }
          if (path.equals("/api/attachments/pick") && method.equals("POST")) {
            synchronized (engine) {
              if (engine.busy()) throw new J.ApiError(
                409,
                "Stop the active task first."
              );
              attachmentProject = engine.workspace.root.getCanonicalPath();
            }
            runOnUiThread(() ->
              startActivityForResult(
                new Intent(Intent.ACTION_OPEN_DOCUMENT)
                  .setType("*/*")
                  .addCategory(Intent.CATEGORY_OPENABLE)
                  .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true),
                105
              )
            );
            respond(id, 200, J.obj("pending", true));
            return;
          }
          if (path.equals("/api/relay/config")) {
            RelayBridge bridge = new RelayBridge(MainActivity.this);
            synchronized (engine) {
              if (method.equals("GET")) respond(id, 200, bridge.status());
              else if (method.equals("DELETE")) {
                bridge.disconnect();
                respond(id, 200, J.obj("configured", false, "running", false));
              } else if (method.equals("POST")) respond(
                id,
                200,
                bridge.configure(body, engine)
              );
              else throw new J.ApiError(405, "Method not allowed.");
            }
            return;
          }
          if (path.equals("/api/relay/requests") && method.equals("GET")) {
            respond(id, 200, new RelayBridge(MainActivity.this).approvals());
            return;
          }
          if (
            path.startsWith("/api/relay/requests/") && method.equals("POST")
          ) {
            synchronized (engine) {
              respond(
                id,
                200,
                new RelayBridge(MainActivity.this).decide(
                  path.substring("/api/relay/requests/".length()),
                  body,
                  engine
                )
              );
            }
            return;
          }
          if (path.equals("/api/commands") && method.equals("POST")) {
            respond(
              id,
              200,
              body.optString("runner", "native").equals("termux")
                ? TermuxRunner.launch(MainActivity.this, body)
                : NativeCommandRunner.launch(MainActivity.this, body)
            );
            return;
          }
          if (path.equals("/api/device/status") && method.equals("GET")) {
            synchronized (engine) {
              respond(
                id,
                200,
                new PhoneProjects(MainActivity.this).status(engine.workspace)
              );
            }
            return;
          }
          if (path.startsWith("/api/device/") && method.equals("POST")) {
            if (path.equals("/api/device/copy")) {
              String value = body.getString("text");
              runOnUiThread(() ->
                (
                  (android.content.ClipboardManager) getSystemService(
                    CLIPBOARD_SERVICE
                  )
                ).setPrimaryClip(ClipData.newPlainText("Forge", value))
              );
              respond(id, 200, J.obj("ok", true));
              return;
            }
            if (engine.busy()) throw new J.ApiError(
              409,
              "Stop the active task before importing or exporting."
            );
            if (path.equals("/api/device/folder")) {
              runOnUiThread(() ->
                startActivityForResult(
                  new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
                    Intent.FLAG_GRANT_READ_URI_PERMISSION |
                      Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
                      Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION |
                      Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
                  ),
                  104
                )
              );
              respond(id, 200, J.obj("pending", true));
              return;
            }
            if (path.equals("/api/device/files")) {
              runOnUiThread(() ->
                startActivityForResult(
                  new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .setType("*/*")
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true),
                  103
                )
              );
              respond(id, 200, J.obj("pending", true));
              return;
            }
            if (path.equals("/api/device/sync")) {
              if (!body.optBoolean("approved")) throw new J.ApiError(
                403,
                "Approve syncing changes to the phone folder."
              );
              respond(id, 200, J.obj("pending", true));
              try {
                synchronized (engine) {
                  if (engine.busy()) throw new IOException(
                    "Stop the active task before syncing."
                  );
                  deviceResult(
                    new PhoneProjects(MainActivity.this)
                      .sync(engine.workspace)
                      .getString("message"),
                    false
                  );
                }
              } catch (Exception error) {
                deviceResult(error.getMessage(), false);
              }
              return;
            }
            if (path.equals("/api/device/import")) {
              runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                  .setType("application/zip")
                  .addCategory(Intent.CATEGORY_OPENABLE);
                startActivityForResult(intent, 101);
              });
              respond(id, 200, J.obj("pending", true));
              return;
            }
            if (path.equals("/api/device/export")) {
              runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                  .setType("application/zip")
                  .addCategory(Intent.CATEGORY_OPENABLE)
                  .putExtra(Intent.EXTRA_TITLE, "forge-project.zip");
                startActivityForResult(intent, 102);
              });
              respond(id, 200, J.obj("pending", true));
              return;
            }
          }
          synchronized (engine) {
            Object result = engine.route(path, method, body);
            respond(id, 200, result);
          }
        } catch (Exception e) {
          respond(
            id,
            e instanceof J.ApiError ? ((J.ApiError) e).status : 400,
            J.obj(
              "error",
              e.getMessage() == null
                ? "Native operation failed."
                : e.getMessage()
            )
          );
        }
      });
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (
      result != RESULT_OK ||
      data == null ||
      (data.getData() == null && data.getClipData() == null)
    ) return;
    Uri uri = data.getData();
    io.execute(() -> {
      try {
        ForgeEngine engine = ForgeEngine.get(this);
        synchronized (engine) {
          if (engine.busy()) throw new Exception(
            "A task started while the picker was open. Stop it and retry."
          );
          if (request == 105) {
            if (
              attachmentProject == null ||
              !attachmentProject.equals(
                engine.workspace.root.getCanonicalPath()
              )
            ) throw new IOException(
              "Project changed while choosing attachments. Choose the files again."
            );
            ChatAttachments attachments = new ChatAttachments(
              this,
              engine.workspace
            );
            java.util.List<Uri> selected = new java.util.ArrayList<>();
            if (data.getClipData() != null) {
              if (data.getClipData().getItemCount() > 8) throw new IOException(
                "Choose at most 8 files at once."
              );
              for (
                int i = 0;
                i < data.getClipData().getItemCount();
                i++
              ) selected.add(data.getClipData().getItemAt(i).getUri());
            } else selected.add(uri);
            try {
              for (Uri attachment : selected) attachments.add(attachment);
            } finally {
              runOnUiThread(() -> {
                if (web != null) web.evaluateJavascript(
                  "window.dispatchEvent(new Event('forge:attachments'))",
                  null
                );
              });
            }
            deviceResult(
              "Attachments added to this project's library. Select the files to include in your next message.",
              false
            );
            return;
          } else if (request == 104) {
            int flags =
              data.getFlags() &
              (Intent.FLAG_GRANT_READ_URI_PERMISSION |
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if (
              (flags & Intent.FLAG_GRANT_READ_URI_PERMISSION) == 0
            ) throw new IOException("Read access is required.");
            if ((flags & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0) {
              getContentResolver().takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION |
                  Intent.FLAG_GRANT_WRITE_URI_PERMISSION
              );
            } else {
              getContentResolver().takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
              );
            }
            new PhoneProjects(this).open(engine.workspace, uri);
            engine.rememberWorkspace();
          } else if (request == 103) {
            importDocuments(engine, data);
            engine.rememberWorkspace();
          } else if (request == 101) {
            InputStream input = getContentResolver().openInputStream(uri);
            if (input == null) throw new IOException("Cannot open this ZIP.");
            engine.workspace.importZip(input);
            engine.rememberWorkspace();
          } else if (request == 102) {
            OutputStream output = getContentResolver().openOutputStream(uri);
            if (output == null) throw new IOException(
              "Cannot export to this destination."
            );
            engine.workspace.exportZip(output);
          }
        }
        deviceResult(
          request == 104
            ? "Phone folder opened as a working copy. Use Sync to phone folder to write changes back."
            : request == 102
              ? "Project exported"
              : "Files imported on this device",
          request != 102
        );
      } catch (Exception e) {
        runOnUiThread(() ->
          Toast.makeText(this, e.getMessage(), Toast.LENGTH_LONG).show()
        );
      }
    });
  }

  private void deviceResult(String message, boolean workspaceChanged) {
    runOnUiThread(() -> {
      Toast.makeText(this, message, Toast.LENGTH_LONG).show();
      if (web != null) web.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('forge:device-result',{detail:" +
          JSONObject.quote(
            message == null ? "Device operation finished" : message
          ) +
          "}));" +
          (workspaceChanged
            ? "window.dispatchEvent(new Event('forge:workspace'))"
            : ""),
        null
      );
    });
  }

  private void importDocuments(
    ForgeEngine engine,
    Intent data
  ) throws Exception {
    File previous = engine.workspace.root;
    File imported = new File(
      engine.workspace.projects,
      "files-" + java.util.UUID.randomUUID()
    );
    if (!imported.mkdirs()) throw new IOException(
      "Cannot create import folder."
    );
    engine.workspace.root = imported;
    try {
      java.util.List<Uri> documents = new java.util.ArrayList<>();
      if (data.getClipData() != null) {
        if (
          data.getClipData().getItemCount() > PhoneProjects.MAX_FILES
        ) throw new IOException("Too many files.");
        for (
          int i = 0;
          i < data.getClipData().getItemCount();
          i++
        ) documents.add(data.getClipData().getItemAt(i).getUri());
      } else documents.add(data.getData());
      long total = 0;
      for (Uri document : documents) {
        String name = null;
        try (
          android.database.Cursor cursor = getContentResolver().query(
            document,
            new String[] { android.provider.OpenableColumns.DISPLAY_NAME },
            null,
            null,
            null
          )
        ) {
          if (cursor != null && cursor.moveToFirst()) name = cursor.getString(
            0
          );
        }
        PhoneProjects.validateName(name);
        File target = engine.workspace.safe(name);
        if (target.exists()) throw new IOException(
          "Duplicate filename: " + name
        );
        InputStream input = getContentResolver().openInputStream(document);
        if (input == null) throw new IOException("Cannot read " + name);
        byte[] bytes = Workspace.bounded(input, PhoneProjects.MAX_FILE);
        if (
          (total += bytes.length) > PhoneProjects.MAX_TOTAL
        ) throw new IOException("Import exceeds 256 MB.");
        java.nio.file.Files.write(target.toPath(), bytes);
      }
    } catch (Exception error) {
      engine.workspace.root = previous;
      Workspace.deleteTree(imported);
      throw error;
    }
  }

  @Override
  public void onBackPressed() {
    if (web != null && web.canGoBack()) web.goBack();
    else super.onBackPressed();
  }

  @Override
  protected void onDestroy() {
    if (web != null) {
      web.removeJavascriptInterface("ForgeAndroid");
      web.destroy();
      web = null;
    }
    io.shutdown();
    super.onDestroy();
  }
}
