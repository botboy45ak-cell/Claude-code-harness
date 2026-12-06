package dev.forge.mobile;

import android.app.*;
import android.content.*;
import android.os.*;

public final class AgentService extends Service {

  private String activeId;
  private static volatile String currentJob;
  private final Handler handler = new Handler(Looper.getMainLooper());

  @Override
  public void onCreate() {
    super.onCreate();
    NotificationManager manager = getSystemService(NotificationManager.class);
    manager.createNotificationChannel(
      new NotificationChannel(
        "forge-tasks",
        "Coding tasks",
        NotificationManager.IMPORTANCE_LOW
      )
    );
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent == null) {
      stopSelf();
      return START_NOT_STICKY;
    }
    String id = intent.getStringExtra("jobId");
    if ("finish".equals(intent.getAction())) {
      if (id != null && id.equals(activeId)) finish();
      return START_NOT_STICKY;
    }
    activeId = id;
    currentJob = id;
    Intent open = new Intent(this, MainActivity.class);
    PendingIntent pending = PendingIntent.getActivity(
      this,
      0,
      open,
      PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
    );
    startForeground(
      7,
      new Notification.Builder(this, "forge-tasks")
        .setSmallIcon(dev.forge.mobile.R.drawable.ic_forge)
        .setContentTitle("Forge is working on your project")
        .setContentText("Open Forge to review progress or stop the task.")
        .setContentIntent(pending)
        .setOngoing(true)
        .build()
    );
    if (intent.getBooleanExtra("termux", false)) {
      handler.postDelayed(() -> {
        if (id.equals(activeId)) {
          try {
            ForgeEngine.get(this).interrupt(
              id,
              "No Termux result received within three minutes. Check Termux permissions and allow-external-apps. The external command may still be running."
            );
          } catch (Exception ignored) {}
          finish();
        }
      }, 180000);
    } else new Thread(() -> {
      try {
        ForgeEngine engine = ForgeEngine.get(this);
        org.json.JSONObject job = engine.jobs.get(id);
        if (
          job != null && job.optString("provider").equals("android-shell")
        ) NativeCommandRunner.run(engine, id);
        else engine.runAgent(id);
      } catch (Exception ignored) {}
      handler.post(() -> {
        if (id.equals(activeId)) finish();
      });
    }, "forge-agent").start();
    return START_NOT_STICKY;
  }

  private void finish() {
    activeId = null;
    currentJob = null;
    handler.removeCallbacksAndMessages(null);
    stopForeground(STOP_FOREGROUND_REMOVE);
    stopSelf();
  }

  static void complete(Context context, String id) {
    if (id == null || !id.equals(currentJob)) return;
    context.startService(
      new Intent(context, AgentService.class)
        .setAction("finish")
        .putExtra("jobId", id)
    );
  }

  @Override
  public void onTimeout(int startId, int fgsType) {
    try {
      if (activeId != null) ForgeEngine.get(this).interrupt(
        activeId,
        "Android reached the foreground execution time limit."
      );
    } catch (Exception ignored) {}
    finish();
  }

  @Override
  public void onDestroy() {
    if (activeId != null) {
      try {
        ForgeEngine.get(this).interrupt(
          activeId,
          "Android stopped the execution service. No automatic retry was made."
        );
      } catch (Exception ignored) {}
    }
    currentJob = null;
    handler.removeCallbacksAndMessages(null);
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}
