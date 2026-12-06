package dev.forge.mobile;

import android.Manifest;
import android.app.PendingIntent;
import android.content.*;
import android.content.pm.PackageManager;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class TermuxRunner {

  static JSONObject launch(
    MainActivity activity,
    JSONObject body
  ) throws Exception {
    ForgeEngine engine = ForgeEngine.get(activity);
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
      if (command.isEmpty() || command.length() > 4000) throw new J.ApiError(
        400,
        "Command must contain 1–4,000 characters."
      );
      try {
        activity.getPackageManager().getPackageInfo("com.termux", 0);
      } catch (PackageManager.NameNotFoundException e) {
        throw new J.ApiError(
          400,
          "Install a compatible Termux build, then follow Device tools setup. Termux is optional; file editing and model APIs work without it."
        );
      }
      if (
        activity.checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
        PackageManager.PERMISSION_GRANTED
      ) {
        activity.runOnUiThread(() ->
          activity.requestPermissions(
            new String[] { "com.termux.permission.RUN_COMMAND" },
            41
          )
        );
        throw new J.ApiError(
          403,
          "Allow Termux command execution in the Android permission prompt, then retry. If no prompt appears, enable the permission in Android app settings."
        );
      }
      JSONObject snapshot = engine.workspace.snapshot();
      String script = new String(
        Workspace.bounded(activity.getAssets().open("termux-runner.py"), 32768),
        StandardCharsets.UTF_8
      );
      JSONObject job = engine.newJob(command, "terminal", "command");
      String id = job.getString("id");
      engine.termuxSnapshots.put(id, snapshot);
      Intent result = new Intent(activity, TermuxResultReceiver.class)
        .setAction("dev.forge.TERMUX_RESULT")
        .putExtra("jobId", id);
      int mutable =
        android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
      PendingIntent callback = PendingIntent.getBroadcast(
        activity,
        id.hashCode(),
        result,
        PendingIntent.FLAG_ONE_SHOT | mutable
      );
      Intent run = new Intent("com.termux.RUN_COMMAND").setClassName(
        "com.termux",
        "com.termux.app.RunCommandService"
      );
      run.putExtra(
        "com.termux.RUN_COMMAND_PATH",
        "/data/data/com.termux/files/usr/bin/python"
      );
      run.putExtra("com.termux.RUN_COMMAND_ARGUMENTS", new String[] {
        "-c",
        script,
        Base64.encodeToString(
          snapshot.toString().getBytes(StandardCharsets.UTF_8),
          Base64.NO_WRAP
        ),
        command,
      });
      run.putExtra(
        "com.termux.RUN_COMMAND_WORKDIR",
        "/data/data/com.termux/files/home"
      );
      run.putExtra("com.termux.RUN_COMMAND_BACKGROUND", true);
      run.putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", callback);
      engine.startService(id, true);
      try {
        activity.startService(run);
      } catch (Exception e) {
        engine.interrupt(
          id,
          "Termux launch failed. Check its permissions and allow-external-apps setting."
        );
        AgentService.complete(activity, id);
        throw e;
      }
      return job;
    }
  }
}
