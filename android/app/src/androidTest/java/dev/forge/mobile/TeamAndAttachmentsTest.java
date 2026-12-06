package dev.forge.mobile;

import static org.junit.Assert.*;

import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public final class TeamAndAttachmentsTest {

  private static JSONObject message(String content) {
    return J.obj("role", "assistant", "content", content);
  }

  private static JSONObject tool(String name, JSONObject args) {
    return J.obj(
      "role",
      "assistant",
      "content",
      JSONObject.NULL,
      "tool_calls",
      J.arr(
        J.obj(
          "id",
          "call-" + name,
          "type",
          "function",
          "function",
          J.obj("name", name, "arguments", args.toString())
        )
      )
    );
  }

  static final class ModelServer implements AutoCloseable {

    final ServerSocket socket = new ServerSocket(0);
    final List<JSONObject> requests = new ArrayList<>();
    final Thread worker;
    volatile Throwable error;

    ModelServer(JSONObject... replies) throws Exception {
      socket.setSoTimeout(15000);
      worker = new Thread(() -> {
        try {
          for (JSONObject reply : replies)
            try (Socket client = socket.accept()) {
              client.setSoTimeout(15000);
              InputStream input = client.getInputStream();
              int length = 0;
              String line;
              while (!(line = line(input)).isEmpty())
                if (
                  line.toLowerCase(Locale.ROOT).startsWith("content-length:")
                ) length = Integer.parseInt(line.substring(15).trim());
              if (
                length <= 0 || length > 2 * 1024 * 1024
              ) throw new IOException("Unexpected request size: " + length);
              byte[] body = new byte[length];
              int at = 0,
                count;
              while (
                  at < length &&
                  (count = input.read(body, at, length - at)) != -1
                )
                at += count;
              requests.add(
                new JSONObject(new String(body, StandardCharsets.UTF_8))
              );
              byte[] data = J.obj("choices", J.arr(J.obj("message", reply)))
                .toString()
                .getBytes(StandardCharsets.UTF_8);
              OutputStream output = client.getOutputStream();
              output.write(
                (
                  "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: " +
                  data.length +
                  "\r\nConnection: close\r\n\r\n"
                ).getBytes(StandardCharsets.US_ASCII)
              );
              output.write(data);
              output.flush();
            }
        } catch (Throwable failure) {
          if (!socket.isClosed()) error = failure;
        }
      }, "forge-test-provider");
      worker.start();
    }

    private static String line(InputStream input) throws IOException {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      int b;
      while ((b = input.read()) != -1) {
        if (b == '\n') break;
        if (b != '\r') out.write(b);
        if (out.size() > 10000) throw new IOException("Header too long");
      }
      return out.toString("US-ASCII");
    }

    public void close() throws Exception {
      socket.close();
      worker.join(3000);
      if (error != null) throw new AssertionError(error);
    }
  }

  @Test
  public void teamLeadReviewsSpecialistBeforeUserChanges() throws Exception {
    ForgeEngine engine = ForgeEngine.get(
      ApplicationProvider.getApplicationContext()
    );
    File previous = engine.workspace.root;
    Map<String, JSONObject> saved = new LinkedHashMap<>(engine.connections);
    String id = null;
    try (
      ModelServer model = new ModelServer(
        tool(
          "delegate_task",
          J.obj("member", "specialist-1", "task", "Investigate and suggest")
        ),
        tool(
          "propose_file",
          J.obj("path", "team.txt", "content", "worker suggestion")
        ),
        message("Suggestion only; tests not run."),
        tool(
          "propose_file",
          J.obj("path", "team.txt", "content", "reviewed by head")
        ),
        message("Reviewed. Human approval still required.")
      )
    ) {
      engine.workspace.select(
        new File(
          engine.workspace.projects,
          "team-test-" + System.nanoTime()
        ).getPath()
      );
      engine.connections.clear();
      JSONObject lead = J.obj(
        "id",
        "ollama",
        "provider",
        "ollama",
        "kind",
        "local",
        "name",
        "Test model",
        "model",
        "test",
        "url",
        "http://127.0.0.1:" + model.socket.getLocalPort(),
        "apiKey",
        ""
      );
      engine.connections.put("ollama", lead);
      JSONObject job = engine.newJob(
        "Build a small example",
        "ollama",
        "agent"
      );
      id = job.getString("id");
      job.put(
        "team",
        AgentTeam.roster(engine.connections, lead, new JSONObject())
      );
      job.put("teamEvents", new JSONArray());
      engine.runAgent(id);
      assertEquals(job.toString(), "complete", job.getString("status"));
      assertEquals(1, job.getJSONArray("proposals").length());
      assertEquals(
        "reviewed by head",
        job.getJSONArray("proposals").getJSONObject(0).getString("content")
      );
      assertEquals(
        "complete",
        job.getJSONArray("teamEvents").getJSONObject(0).getString("status")
      );
      assertFalse(engine.workspace.safe("team.txt").exists());
      assertEquals(5, model.requests.size());
      assertTrue(
        model.requests
          .get(0)
          .getJSONArray("tools")
          .toString()
          .contains("delegate_task")
      );
      assertFalse(
        model.requests
          .get(1)
          .getJSONArray("tools")
          .toString()
          .contains("delegate_task")
      );
    } finally {
      File project = engine.workspace.root;
      engine.workspace.root = previous;
      if (!project.equals(previous)) Workspace.deleteTree(project);
      engine.connections.clear();
      engine.connections.putAll(saved);
      java.lang.reflect.Method persist = ForgeEngine.class.getDeclaredMethod(
        "saveConnections"
      );
      persist.setAccessible(true);
      persist.invoke(engine);
      if (id != null) {
        engine.jobs.remove(id);
        engine.saveJobs();
      }
    }
  }

  @Test
  public void specialistSuggestionsCannotBypassHeadReview() throws Exception {
    ForgeEngine engine = ForgeEngine.get(
      ApplicationProvider.getApplicationContext()
    );
    String id = null;
    try {
      JSONObject job = engine.newJob(
        "Review-only fixture",
        "ollama",
        "specialist"
      );
      id = job.getString("id");
      job.put("reviewOnly", true);
      engine.stage(job, "not-saved.txt", "suggestion");
      job.put("status", "complete");
      JSONObject proposal = job.getJSONArray("proposals").getJSONObject(0);
      assertEquals("suggestion", proposal.getString("status"));
      try {
        engine.route(
          "/api/jobs/" + id + "/proposals/" + proposal.getString("id"),
          "POST",
          J.obj("action", "apply")
        );
        fail("Must require head review");
      } catch (J.ApiError expected) {
        assertEquals(403, expected.status);
      }
    } finally {
      if (id != null) {
        engine.jobs.remove(id);
        engine.saveJobs();
      }
    }
  }

  @Test
  public void mixedChatAttachmentsPreserveBytesAndReportActualContextMode() throws Exception {
    android.content.Context context =
      ApplicationProvider.getApplicationContext();
    android.content.ContentResolver resolver = context.getContentResolver();
    resolver.call(TestDocumentsProvider.TREE, "reset", null, null);
    File temporary = new File(
      context.getCacheDir(),
      "attachments-test-" + System.nanoTime()
    );
    assertTrue(temporary.mkdirs());
    Workspace workspace = new Workspace(temporary);
    ChatAttachments attachments = new ChatAttachments(context, workspace);
    try {
      seed(
        resolver,
        "notes.weird",
        "hello Android".getBytes(StandardCharsets.UTF_8)
      );
      seed(resolver, "clip.mp4", new byte[] { 0, 1, 2, (byte) 255 });
      attachments.add(
        android.provider.DocumentsContract.buildDocumentUri(
          TestDocumentsProvider.AUTHORITY,
          "root/notes.weird"
        )
      );
      attachments.add(
        android.provider.DocumentsContract.buildDocumentUri(
          TestDocumentsProvider.AUTHORITY,
          "root/clip.mp4"
        )
      );
      JSONArray files = attachments.list();
      assertEquals(2, files.length());
      assertEquals("text", files.getJSONObject(0).getString("context"));
      assertEquals(
        "metadata-only",
        files.getJSONObject(1).getString("context")
      );
      JSONArray ids = J.arr(
        files.getJSONObject(0).getString("id"),
        files.getJSONObject(1).getString("id")
      );
      attachments.validate(ids);
      String content = attachments.content("Task", ids, false).toString();
      assertTrue(content.contains("hello Android"));
      assertTrue(content.contains("content was NOT extracted or sent"));
      assertArrayEquals(
        new byte[] { 0, 1, 2, (byte) 255 },
        java.nio.file.Files.readAllBytes(
          new File(
            attachments.directory,
            files.getJSONObject(1).getString("id")
          ).toPath()
        )
      );
      attachments.remove(files.getJSONObject(0).getString("id"));
      assertEquals(1, attachments.list().length());
      try {
        attachments.validate(J.arr("../escape"));
        fail("Attachment traversal");
      } catch (IOException expected) {}
    } finally {
      Workspace.deleteTree(temporary);
      Workspace.deleteTree(attachments.directory);
      resolver.call(TestDocumentsProvider.TREE, "reset", null, null);
    }
  }

  private static void seed(
    android.content.ContentResolver resolver,
    String path,
    byte[] bytes
  ) {
    android.os.Bundle extras = new android.os.Bundle();
    extras.putString("path", path);
    extras.putByteArray("bytes", bytes);
    resolver.call(TestDocumentsProvider.TREE, "seed", null, extras);
  }
}
