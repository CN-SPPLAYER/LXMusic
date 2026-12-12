package com.lxwalnut.music.mobile;

import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

public final class MainThreadWatchdog {
  private static final long CHECK_INTERVAL_MS = 250;
  private static final long STALL_THRESHOLD_MS = 2000;
  private static final long REPORT_COOLDOWN_MS = 2000;
  private static final int STACK_LIMIT = 80;
  private static final int BLOCKED_STACK_LIMIT = 24;

  private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());

  private static final Runnable MARKER =
      new Runnable() {
        @Override
        public void run() {
          lastAckUptimeMs = SystemClock.uptimeMillis();
        }
      };

  private static volatile long lastAckUptimeMs;
  private static long lastReportUptimeMs;

  private MainThreadWatchdog() {}

  public static void start() {
    lastAckUptimeMs = SystemClock.uptimeMillis();
    final HandlerThread watcher = new HandlerThread("MainThreadWatchdog");
    watcher.start();
    final Handler watchHandler = new Handler(watcher.getLooper());
    watchHandler.postDelayed(
        new Runnable() {
          @Override
          public void run() {
            check();
            watchHandler.postDelayed(this, CHECK_INTERVAL_MS);
          }
        },
        CHECK_INTERVAL_MS);
  }

  private static void check() {

    MAIN_HANDLER.post(MARKER);
    final long now = SystemClock.uptimeMillis();
    final long lag = now - lastAckUptimeMs;
    if (lag < STALL_THRESHOLD_MS) return;
    if (now - lastReportUptimeMs < REPORT_COOLDOWN_MS) return;
    lastReportUptimeMs = now;
    dumpMainThread(lag);
  }

  private static void dumpMainThread(long lagMs) {
    final Thread mainThread = Looper.getMainLooper().getThread();
    final StringBuilder sb = new StringBuilder(2048);
    sb.append("main thread stalled ~")
        .append(lagMs)
        .append("ms state=")
        .append(mainThread.getState())
        .append('\n');
    final StackTraceElement[] frames = mainThread.getStackTrace();
    final int limit = Math.min(frames.length, STACK_LIMIT);
    for (int i = 0; i < limit; i++) {
      sb.append("    at ").append(frames[i]).append('\n');
    }
    if (frames.length > limit) {
      sb.append("    ... ").append(frames.length - limit).append(" more frames");
    }
    Log.e("MainThreadWatchdog", sb.toString());
    dumpBlockedThreads();
  }

  private static void dumpBlockedThreads() {
    for (final Thread t : Thread.getAllStackTraces().keySet()) {
      if (t.getState() != Thread.State.BLOCKED) continue;
      final StackTraceElement[] frames = t.getStackTrace();
      if (frames.length == 0) continue;
      final StringBuilder sb = new StringBuilder(512);
      sb.append("blocked thread name=").append(t.getName()).append('\n');
      final int limit = Math.min(frames.length, BLOCKED_STACK_LIMIT);
      for (int i = 0; i < limit; i++) {
        sb.append("    at ").append(frames[i]).append('\n');
      }
      Log.e("MainThreadWatchdog", sb.toString());
    }
  }
}
