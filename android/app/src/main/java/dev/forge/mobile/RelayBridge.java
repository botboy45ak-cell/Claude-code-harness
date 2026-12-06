package dev.forge.mobile;

import android.content.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import org.json.*;

final class RelayBridge {

  private final Context context;
  private final File configFile;

  RelayBridge(Context context) {
    this.context = context.getApplicationContext();
    configFile = new File(this.context.getFilesDir(), "relay-config.json");
  }

  private JSONObject config() throws Exception {
    if (!configFile.exists()) throw new J.ApiError(
      400,
      "Configure your deployed HTTPS relay first."
    );
    JSONObject stored = new JSONObject(
      new String(
        Files.readAllBytes(configFile.toPath()),
        StandardCharsets.UTF_8
      )
    );
    return new JSONObject(new CredentialVault().decrypt(stored));
  }

  JSONObject status() throws Exception {
    if (!configFile.exists()) return J.obj(
      "configured",
      false,
      "running",
      false
    );
    JSONObject value = config();
    return J.obj(
      "configured",
      true,
      "url",
      value.getString("url"),
      "workspace",
      value.getString("workspace"),
      "running",
      RelayService.running,
      "delegationsLeft",
      value.optInt("delegationsLeft"),
      "lastPoll",
      context.getSharedPreferences("relay", 0).getLong("lastPoll", 0),
      "lastError",
      context.getSharedPreferences("relay", 0).getString("lastError", "")
    );
  }

  JSONObject configure(JSONObject body, ForgeEngine engine) throws Exception {
    if (engine.busy()) throw new J.ApiError(
      409,
      "Stop the current task before pairing a project."
    );
    URI uri = new URI(body.getString("url"));
    if (
      !"https".equals(uri.getScheme()) ||
      uri.getHost() == null ||
      uri.getUserInfo() != null ||
      uri.getQuery() != null ||
      uri.getFragment() != null ||
      !(uri.getPath().isEmpty() || uri.getPath().equals("/"))
    ) throw new J.ApiError(
      400,
      "Use an HTTPS relay origin without a path, query or credentials."
    );
    String token = body.getString("token");
    if (
      token.length() < 32 ||
      token.length() > 1000 ||
      token.contains("\n") ||
      token.contains("\r")
    ) throw new J.ApiError(
      400,
      "Enter the device pairing token (at least 32 characters), not the Claude MCP token."
    );
    JSONObject value = J.obj(
      "url",
      uri.toString().replaceAll("/+$", ""),
      "token",
      token,
      "workspace",
      engine.workspace.root.getCanonicalPath(),
      "delegationsLeft",
      body.optBoolean("allowDelegation") ? 4 : 0
    );
    JSONArray allowedAgents = new JSONArray();
    for (JSONObject c : engine.connections.values())
      if (
        java.util.Arrays.asList("api", "local").contains(c.optString("kind")) &&
        (!c.optString("kind").equals("api") || !c.optString("apiKey").isEmpty())
      ) allowedAgents.put(c.getString("id"));
    value.put("allowedAgents", allowedAgents);
    JSONObject info = request(value, "/device/info", null);
    if (info.optInt("protocol") != 1) throw new IOException(
      "Incompatible relay."
    );
    saveConfig(value);
    context.startForegroundService(new Intent(context, RelayService.class));
    return status();
  }

  private void saveConfig(JSONObject value) throws Exception {
    JSONObject encrypted = new CredentialVault().encrypt(value.toString());
    File temp = File.createTempFile("relay-", ".tmp", context.getFilesDir());
    try {
      Files.write(
        temp.toPath(),
        encrypted.toString().getBytes(StandardCharsets.UTF_8)
      );
      Files.move(
        temp.toPath(),
        configFile.toPath(),
        StandardCopyOption.REPLACE_EXISTING,
        StandardCopyOption.ATOMIC_MOVE
      );
    } finally {
      temp.delete();
    }
  }

  void disconnect() {
    context.stopService(new Intent(context, RelayService.class));
    configFile.delete();
  }

  JSONObject request(
    JSONObject config,
    String path,
    JSONObject body
  ) throws Exception {
    HttpURLConnection connection = (HttpURLConnection) new URL(
      config.getString("url") + path
    ).openConnection();
    try {
      connection.setInstanceFollowRedirects(false);
      connection.setConnectTimeout(10000);
      connection.setReadTimeout(15000);
      connection.setRequestProperty(
        "Authorization",
        "Bearer " + config.getString("token")
      );
      if (body != null) {
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json");
        try (OutputStream output = connection.getOutputStream()) {
          output.write(body.toString().getBytes(StandardCharsets.UTF_8));
        }
      }
      int status = connection.getResponseCode();
      if (status < 200 || status >= 300) throw new IOException(
        "Relay returned " +
          status +
          ". Check pairing, network and service configuration."
      );
      return new JSONObject(
        new String(
          Workspace.bounded(connection.getInputStream(), 1024 * 1024),
          StandardCharsets.UTF_8
        )
      );
    } finally {
      connection.disconnect();
    }
  }

  void poll() throws Exception {
    JSONObject value = config();
    JSONObject next = request(value, "/device/poll", new JSONObject());
    context
      .getSharedPreferences("relay", 0)
      .edit()
      .putLong("lastPoll", System.currentTimeMillis())
      .putString("lastError", "")
      .apply();
    if (next.optBoolean("idle")) return;
    String id = next.getString("id");
    if (!id.matches("[a-f0-9]{48}")) throw new IOException(
      "Invalid relay request ID."
    );
    JSONObject response;
    try {
      ForgeEngine engine = ForgeEngine.get(context);
      synchronized (engine) {
        JSONObject latest = config();
        if (
          !latest.getString("token").equals(value.getString("token")) ||
          !latest.getString("url").equals(value.getString("url"))
        ) throw new IOException("Pairing changed or revoked.");
        if (
          !engine.workspace.root
            .getCanonicalPath()
            .equals(value.getString("workspace"))
        ) throw new IOException(
          "Selected project changed. Re-pair explicitly before allowing Claude to access it."
        );
        response = J.obj(
          "result",
          dispatch(engine, next.getString("tool"), next.getJSONObject("args"))
        );
      }
    } catch (Exception error) {
      response = J.obj(
        "error",
        error.getMessage() == null ? "Phone tool failed" : error.getMessage()
      );
    }
    if (
      response.toString().getBytes(StandardCharsets.UTF_8).length > 900000
    ) response = J.obj(
      "error",
      "Phone result exceeds the relay response limit. Request a smaller file or specialist task."
    );
    // Never repeat a delivered tool on a result-network failure.
    request(value, "/device/result/" + id, response);
  }

  private boolean allowed(JSONObject paired, String id) throws Exception {
    JSONArray allowed = paired.optJSONArray("allowedAgents");
    if (allowed == null) return false;
    for (int i = 0; i < allowed.length(); i++) if (
      allowed.getString(i).equals(id)
    ) return true;
    return false;
  }

  private Object dispatch(
    ForgeEngine engine,
    String tool,
    JSONObject args
  ) throws Exception {
    if (tool.equals("list_agents")) {
      JSONObject paired = config();
      JSONArray available = new JSONArray();
      if (
        paired.optInt("delegationsLeft") > 0
      ) for (JSONObject c : engine.connections.values())
        if (
          allowed(paired, c.optString("id")) &&
          java.util.Arrays.asList("api", "local").contains(
            c.optString("kind")
          ) &&
          (!c.optString("kind").equals("api") ||
            !c.optString("apiKey").isEmpty())
        ) available.put(
          J.obj(
            "id",
            c.getString("id"),
            "name",
            c.optString("name"),
            "model",
            c.optString("model")
          )
        );
      return J.obj(
        "agents",
        available,
        "delegationsLeft",
        paired.optInt("delegationsLeft")
      );
    }
    if (tool.equals("delegate_agent")) {
      if (engine.busy()) throw new IOException(
        "Phone is busy. No specialist started."
      );
      JSONObject paired = config();
      int left = paired.optInt("delegationsLeft");
      if (left <= 0) throw new IOException(
        "API delegation is not authorized or its 4-task pairing budget is exhausted. Ask the owner to authorize it in Forge."
      );
      JSONObject c = engine.connections.get(args.getString("connection"));
      String task = args.getString("task");
      if (
        c == null ||
        !allowed(paired, c.optString("id")) ||
        !java.util.Arrays.asList("api", "local").contains(
          c.optString("kind")
        ) ||
        (c.optString("kind").equals("api") &&
          c.optString("apiKey").isEmpty()) ||
        task.trim().isEmpty() ||
        task.length() > 12000
      ) throw new IOException(
        "Choose a configured API/local specialist and a task under 12,000 characters."
      );
      paired.put("delegationsLeft", left - 1);
      saveConfig(paired);
      JSONObject job = engine.newJob(task, c.getString("id"), "specialist");
      job.put("reviewOnly", true);
      engine.saveJobs();
      engine.startService(job.getString("id"), false);
      return J.obj(
        "id",
        job.getString("id"),
        "status",
        "running",
        "note",
        "Poll task_status. Review suggestions, then call propose_file yourself. Specialist suggestions cannot be applied directly."
      );
    }
    if (tool.equals("list_files")) return engine.workspace.list();
    if (tool.equals("read_file")) return J.obj(
      "path",
      args.getString("path"),
      "content",
      engine.workspace.read(args.getString("path"))
    );
    if (tool.equals("propose_file")) {
      if (engine.busy()) throw new IOException(
        "Phone is busy; no changes were staged."
      );
      String path = args.getString("path"),
        content = args.getString("content");
      engine.workspace.original(path);
      if (
        content.getBytes(StandardCharsets.UTF_8).length > Workspace.LIMIT
      ) throw new IOException("Proposal exceeds text limit.");
      JSONObject job = engine.newJob(
        "Claude MCP proposal: " + path,
        "mcp",
        "agent"
      );
      try {
        engine.stage(job, path, content);
        job.put("status", "complete");
        job.put(
          "output",
          "Claude proposed a change. Review in Forge before applying."
        );
      } catch (Exception error) {
        job.put("status", "error");
        job.put("error", error.getMessage());
        throw error;
      } finally {
        engine.saveJobs();
      }
      return J.obj(
        "jobId",
        job.getString("id"),
        "status",
        "awaiting_file_review",
        "written",
        false
      );
    }
    if (tool.equals("request_command")) {
      String command = args.getString("command");
      if (
        command.trim().isEmpty() || command.length() > 4000
      ) throw new IOException("Invalid command.");
      JSONArray all = approvals();
      if (all.length() >= 30) {
        JSONArray kept = new JSONArray();
        boolean removed = false;
        for (int i = 0; i < all.length(); i++) {
          JSONObject item = all.getJSONObject(i);
          if (!removed && !item.optString("status").equals("pending")) {
            removed = true;
            continue;
          }
          kept.put(item);
        }
        if (!removed) throw new IOException(
          "Approval queue full. Decide existing requests first."
        );
        all = kept;
      }
      JSONObject approval = J.obj(
        "id",
        UUID.randomUUID().toString(),
        "command",
        command,
        "root",
        engine.workspace.root.getCanonicalPath(),
        "status",
        "pending",
        "created",
        AgentTeam.now()
      );
      all.put(approval);
      saveApprovals(all);
      return J.obj(
        "id",
        approval.getString("id"),
        "status",
        "awaiting_phone_approval",
        "executed",
        false
      );
    }
    if (tool.equals("task_status")) {
      for (int i = 0; i < approvals().length(); i++) {
        JSONObject approval = approvals().getJSONObject(i);
        if (
          approval.optString("id").equals(args.getString("id"))
        ) return approval;
      }
      JSONObject job = engine.jobs.get(args.getString("id"));
      if (
        job == null ||
        !job.optString("root").equals(engine.workspace.root.getPath())
      ) throw new IOException("Task not found in paired project.");
      JSONObject status = J.obj(
        "id",
        job.getString("id"),
        "status",
        job.optString("status"),
        "output",
        job.optString("output"),
        "error",
        job.optString("error")
      );
      if (
        job.optBoolean("reviewOnly") &&
        !job.optString("status").equals("running")
      ) {
        JSONArray suggestions = new JSONArray(),
          proposals = job.getJSONArray("proposals");
        for (int i = 0; i < proposals.length(); i++) suggestions.put(
          J.obj(
            "path",
            proposals.getJSONObject(i).getString("path"),
            "content",
            proposals.getJSONObject(i).getString("content")
          )
        );
        if (suggestions.toString().length() > 55000) throw new IOException(
          "Specialist suggestions too large. Assign a smaller task."
        );
        status.put("suggestions", suggestions);
      }
      return status;
    }
    throw new IOException("Unknown phone tool.");
  }

  JSONArray approvals() throws Exception {
    return new JSONArray(
      context.getSharedPreferences("relay", 0).getString("approvals", "[]")
    );
  }

  private void saveApprovals(JSONArray values) throws IOException {
    if (
      !context
        .getSharedPreferences("relay", 0)
        .edit()
        .putString("approvals", values.toString())
        .commit()
    ) throw new IOException("Could not save approval queue.");
  }

  JSONObject decide(
    String id,
    JSONObject body,
    ForgeEngine engine
  ) throws Exception {
    JSONArray all = approvals();
    for (int i = 0; i < all.length(); i++) {
      JSONObject item = all.getJSONObject(i);
      if (!item.getString("id").equals(id)) continue;
      if (!item.getString("status").equals("pending")) throw new J.ApiError(
        409,
        "Request already decided. Never retry execution blindly."
      );
      if (
        !item.getString("root").equals(engine.workspace.root.getCanonicalPath())
      ) throw new J.ApiError(
        409,
        "Switch back to the requested project before deciding."
      );
      if (body.optBoolean("approved")) {
        if (engine.busy()) throw new J.ApiError(
          409,
          "Stop the active task first."
        );
        // Persist intent BEFORE launch. A crash cannot cause an automatic replay.
        item.put("status", "launch_requested");
        saveApprovals(all);
        try {
          JSONObject job = NativeCommandRunner.launch(
            context,
            J.obj("command", item.getString("command"), "approved", true)
          );
          item.put("jobId", job.getString("id"));
          item.put("status", "started");
        } catch (Exception error) {
          item.put("status", "launch_failed");
          item.put("error", error.getMessage());
          throw error;
        } finally {
          saveApprovals(all);
        }
      } else {
        item.put("status", "rejected");
        saveApprovals(all);
      }
      return item;
    }
    throw new J.ApiError(404, "Approval not found.");
  }
}
