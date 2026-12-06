package dev.forge.mobile;

import android.content.*;
import android.os.Bundle;
import org.json.*;

public final class TermuxResultReceiver extends BroadcastReceiver {

  @Override
  public void onReceive(Context context, Intent intent) {
    PendingResult pending = goAsync();
    new Thread(() -> {
      String id = intent.getStringExtra("jobId");
      try {
        ForgeEngine engine = ForgeEngine.get(context);
        synchronized (engine) {
          JSONObject job = engine.jobs.get(id);
          if (
            job == null ||
            !job.optString("status").equals("running") ||
            !job.optString("kind").equals("command")
          ) return;
          Bundle bundle = intent.getBundleExtra(
            "com.termux.RUN_COMMAND_RESULT"
          );
          if (bundle == null) throw new Exception(
            "Termux returned no result. Check its setup and version."
          );
          String stdout = bundle.getString("stdout", "");
          if (stdout.length() > 300000) throw new Exception(
            "Termux result exceeded the import limit."
          );
          if (bundle.getInt("exitCode", -1) != 0) throw new Exception(
            "Termux runner failed: " +
              bundle.getString(
                "stderr",
                "Install Python in Termux and enable external commands."
              )
          );
          JSONObject result = new JSONObject(stdout.trim());
          if (
            !job.getString("root").equals(engine.workspace.root.getPath())
          ) throw new Exception(
            "Project changed; snapshot changes were not imported."
          );
          JSONArray files = result.optJSONArray("files");
          if (files != null) for (
            int i = 0;
            i < Math.min(files.length(), 200);
            i++
          ) {
            JSONObject file = files.getJSONObject(i);
            engine.stage(
              job,
              file.getString("path"),
              file.getString("content")
            );
          }
          int exit = result.optInt("exitCode", 1);
          job.put("exitCode", exit);
          job.put(
            "output",
            result.optString("stdout") +
              "\n" +
              result.optString("stderr") +
              "\n" +
              result.optString("note") +
              "\nSnapshot: " +
              result.optString("directory")
          );
          job.put("status", exit == 0 ? "complete" : "error");
          if (exit != 0) job.put(
            "error",
            "Command exited with code " + exit + "."
          );
          job.put("activity", "Termux result received; review changed files");
          engine.saveJobs();
        }
      } catch (Exception e) {
        try {
          ForgeEngine.get(context).interrupt(id, e.getMessage());
        } catch (Exception ignored) {}
      } finally {
        try {
          ForgeEngine.get(context).termuxSnapshots.remove(id);
          AgentService.complete(context, id);
        } catch (Exception ignored) {}
        pending.finish();
      }
    }, "forge-termux-result").start();
  }
}
