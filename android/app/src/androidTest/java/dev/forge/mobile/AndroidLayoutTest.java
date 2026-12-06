package dev.forge.mobile;

import static org.junit.Assert.*;

import android.os.Build;
import android.view.*;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public final class AndroidLayoutTest {

  @Test
  public void nativeLayoutLoadsNavigationInsideSystemInsets() throws Exception {
    try (
      ActivityScenario<MainActivity> scenario = ActivityScenario.launch(
        MainActivity.class
      )
    ) {
      AtomicBoolean loaded = new AtomicBoolean(false);
      for (int attempt = 0; attempt < 25 && !loaded.get(); attempt++) {
        CountDownLatch callback = new CountDownLatch(1);
        scenario.onActivity(activity -> {
          ViewGroup content = activity.findViewById(android.R.id.content);
          ViewGroup container = (ViewGroup) content.getChildAt(0);
          WebView web = (WebView) container.getChildAt(0);
          web.evaluateJavascript(
            "Boolean(document.querySelector('.android-navigation') && document.querySelectorAll('.android-navigation button').length === 4)",
            value -> {
              loaded.set("true".equals(value));
              callback.countDown();
            }
          );
        });
        callback.await(2, TimeUnit.SECONDS);
        if (!loaded.get()) Thread.sleep(300);
      }
      assertTrue(
        "Bundled Android UI and native bridge should render navigation",
        loaded.get()
      );
      scenario.onActivity(activity -> {
        ViewGroup content = activity.findViewById(android.R.id.content);
        ViewGroup container = (ViewGroup) content.getChildAt(0);
        View web = container.getChildAt(0);
        int[] screen = new int[2];
        web.getLocationOnScreen(screen);
        if (
          Build.VERSION.SDK_INT >= 30 && container.getRootWindowInsets() != null
        ) {
          int top = container
            .getRootWindowInsets()
            .getInsets(WindowInsets.Type.systemBars())
            .top;
          assertTrue(
            "WebView content must not overlap the status bar",
            screen[1] >= top
          );
        }
        assertTrue(web.getHeight() > 0);
      });
    }
  }
}
