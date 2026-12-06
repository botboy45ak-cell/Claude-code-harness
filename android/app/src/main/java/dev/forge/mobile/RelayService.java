package dev.forge.mobile;

import android.app.*;
import android.content.*;
import android.os.*;

public final class RelayService extends Service {

  static volatile boolean running;
  private Thread worker;

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (running) return START_NOT_STICKY;
    NotificationManager manager = getSystemService(NotificationManager.class);
    manager.createNotificationChannel(
      new NotificationChannel(
        "forge-relay",
        "Claude connection",
        NotificationManager.IMPORTANCE_LOW
      )
    );
    PendingIntent open = PendingIntent.getActivity(
      this,
      12,
      new Intent(this, MainActivity.class),
      PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
    );
    startForeground(
      12,
      new Notification.Builder(this, "forge-relay")
        .setSmallIcon(R.drawable.ic_forge)
        .setContentTitle("Forge is available to Claude")
        .setContentText(
          "Paired project only. Open Connectors to disconnect or approve requests."
        )
        .setContentIntent(open)
        .setOngoing(true)
        .build()
    );
    running = true;
    worker = new Thread(() -> {
      RelayBridge bridge = new RelayBridge(this);
      while (running && !Thread.currentThread().isInterrupted()) {
        try {
          bridge.poll();
          Thread.sleep(2500);
        } catch (InterruptedException error) {
          Thread.currentThread().interrupt();
          break;
        } catch (Exception error) {
          getSharedPreferences("relay", 0)
            .edit()
            .putString(
              "lastError",
              error.getMessage() == null
                ? "Relay unavailable"
                : error.getMessage()
            )
            .apply();
          try {
            Thread.sleep(10000);
          } catch (InterruptedException stop) {
            Thread.currentThread().interrupt();
            break;
          }
        }
      }
    }, "forge-claude-relay");
    worker.start();
    return START_NOT_STICKY;
  }

  @Override
  public void onTimeout(int startId, int type) {
    stopSelf();
  }

  @Override
  public void onDestroy() {
    running = false;
    if (worker != null) worker.interrupt();
    stopForeground(STOP_FOREGROUND_REMOVE);
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}
