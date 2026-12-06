package dev.forge.mobile;

import android.content.Context;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.json.*;

/** Android system shell, not a Linux distribution and not a security boundary. */
final class NativeCommandRunner {

  static JSONObject launch(Context context, JSONObject body) throws Exception {
    ForgeEngine engine = ForgeEngine.get(context);
    synchronized (engine) {
      if (engine.busy()) throw new J.ApiError(
        409,
        "Stop the current task first."
      );
      if (!body.optBoolean("approved")) throw new J.ApiError(
        403,
        "Explicit command approval is required."
      );
      String command = body.getString("command").trim();
      if (
        command.isEmpty() ||
        command.length() > 4000 ||
        command.indexOf('\0') >= 0
      ) throw new J.ApiError(
        400,
        "Command must contain 1–4,000 characters and no NUL bytes."
      );
      JSONObject job = engine.newJob(command, "android-shell", "command");
      engine.startService(job.getString("id"), false);
      return job;
    }
  }

  static void run(ForgeEngine engine, String id) {
    File snapshot = new File(engine.context.getCacheDir(), "commands/" + id);
    Process process = null;
    JSONObject job = engine.jobs.get(id);
    try {
      Map<String, File> original = new LinkedHashMap<>();
      Map<String, String> hashes = new HashMap<>();
      synchronized (engine) {
        if (engine.cancelled.contains(id)) return;
        if (
          !job.getString("root").equals(engine.workspace.root.getPath())
        ) throw new IOException("Workspace changed.");
        if (!snapshot.mkdirs()) throw new IOException(
          "Cannot create command snapshot."
        );
        PhoneProjects.collect(
          engine.workspace.root,
          "",
          original,
          0,
          new long[] { 0 }
        );
        for (Map.Entry<String, File> entry : original.entrySet()) {
          byte[] bytes = Files.readAllBytes(entry.getValue().toPath());
          hashes.put(entry.getKey(), PhoneProjects.hash(bytes));
          File target = new File(snapshot, entry.getKey());
          if (
            !target.getParentFile().isDirectory() &&
            !target.getParentFile().mkdirs()
          ) throw new IOException("Cannot copy snapshot directory.");
          Files.write(target.toPath(), bytes);
        }
        job.put("activity", "Running Android system shell; no Termux required");
      }
      ProcessBuilder builder = new ProcessBuilder(
        "/system/bin/sh",
        "-c",
        job.getString("prompt")
      );
      builder.directory(snapshot);
      builder.redirectErrorStream(true);
      builder.environment().clear();
      builder.environment().put("PATH", "/system/bin:/system/xbin");
      builder.environment().put("HOME", snapshot.getPath());
      builder.environment().put("TMPDIR", snapshot.getPath());
      builder.environment().put("LANG", "C.UTF-8");
      process = builder.start();
      engine.commandProcesses.put(id, process);
      process.getOutputStream().close();
      final InputStream stream = process.getInputStream();
      ByteArrayOutputStream output = new ByteArrayOutputStream();
      Thread reader = new Thread(() -> {
        try {
          byte[] buffer = new byte[4096];
          int length;
          while ((length = stream.read(buffer)) != -1) {
            synchronized (output) {
              int keep = Math.min(length, 64 * 1024 - output.size());
              if (keep > 0) output.write(buffer, 0, keep);
            }
          }
        } catch (IOException ignored) {}
      }, "forge-command-output");
      reader.setDaemon(true);
      reader.start();
      long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(120);
      boolean timedOut = false;
      while (!process.waitFor(200, TimeUnit.MILLISECONDS)) {
        if (engine.cancelled.contains(id)) {
          process.destroyForcibly();
          return;
        }
        if (System.nanoTime() > deadline) {
          timedOut = true;
          process.destroyForcibly();
          break;
        }
      }
      reader.join(1000);
      stream.close();
      synchronized (engine) {
        if (
          engine.cancelled.contains(id) ||
          !job.optString("status").equals("running")
        ) return;
        int exit = timedOut ? 124 : process.exitValue();
        synchronized (output) {
          job.put(
            "output",
            new String(output.toByteArray(), StandardCharsets.UTF_8)
          );
        }
        job.put("exitCode", exit);
        job.put("status", exit == 0 ? "complete" : "error");
        if (exit != 0) job.put(
          "error",
          timedOut
            ? "Command exceeded the two-minute limit."
            : "Command exited with code " + exit + "."
        );
        if (!timedOut) {
          Map<String, File> after = new LinkedHashMap<>();
          PhoneProjects.collect(snapshot, "", after, 0, new long[] { 0 });
          Workspace copy = new Workspace(
            new File(engine.context.getCacheDir(), "command-reader")
          );
          copy.root = snapshot;
          int proposed = 0,
            skipped = 0;
          long proposalBytes = 0;
          for (Map.Entry<String, File> entry : after.entrySet()) {
            if (
              PhoneProjects.hash(
                Files.readAllBytes(entry.getValue().toPath())
              ).equals(hashes.get(entry.getKey()))
            ) continue;
            if (proposed >= 100 || proposalBytes > 2 * 1024 * 1024) {
              skipped++;
              continue;
            }
            try {
              String content = copy.read(entry.getKey());
              if (
                proposalBytes +
                  content.getBytes(StandardCharsets.UTF_8).length >
                2 * 1024 * 1024
              ) {
                skipped++;
                continue;
              }
              engine.stage(job, entry.getKey(), content);
              proposalBytes += content.getBytes(StandardCharsets.UTF_8).length;
              proposed++;
            } catch (J.ApiError error) {
              skipped++;
            }
          }
          job.put(
            "activity",
            proposed +
              " text changes staged; " +
              skipped +
              " changes skipped. Binary changes and deletions are never auto-applied."
          );
        }
        job.put(
          "output",
          job.optString("output") +
            "\n[Android system shell. Output capped at 64 KB. Snapshot deleted after completion. No Node/Python/Git bundled. Detached child processes may survive Stop; force-stop Forge if needed.]"
        );
        engine.saveJobs();
      }
    } catch (Exception error) {
      synchronized (engine) {
        try {
          if (job != null && job.optString("status").equals("running")) {
            job.put("status", "error");
            job.put(
              "error",
              error.getMessage() == null
                ? "Native command failed."
                : error.getMessage()
            );
            engine.saveJobs();
          }
        } catch (Exception ignored) {}
      }
    } finally {
      engine.commandProcesses.remove(id);
      if (process != null) process.destroyForcibly();
      Workspace.deleteTree(snapshot);
    }
  }
}
