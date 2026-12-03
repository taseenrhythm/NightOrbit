package com.nightorbit.focus;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.Manifest;

/** A timestamp-backed Android alarm plus a silent, lock-screen countdown notification. */
public class TimerAlarm extends BroadcastReceiver {
    private static final String PREF = "timer_alarm";
    private static final String RUNNING_CHANNEL = "nightorbit_running_v2";
    private static final int RUNNING_ID = 121, COMPLETE_ID = 120;
    private static final int TEST_ID = 122;
    private static final long LATE_ALERT_LIMIT = 120_000L;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static Runnable inProcessCheck;
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }
    private static AlarmManager alarms(Context c) {
        return (AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
    }
    private static NotificationManager notifications(Context c) {
        return (NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);
    }
    private static PendingIntent intent(Context c) {
        return PendingIntent.getBroadcast(c, COMPLETE_ID, new Intent(c, TimerAlarm.class),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static PendingIntent open(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || alarms(c).canScheduleExactAlarms();
    }
    static boolean canNotify(Context c) {
        return (Build.VERSION.SDK_INT < 33 ||
            c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
            && notifications(c).areNotificationsEnabled();
    }
    private static String label(String mode) {
        if ("short".equals(mode)) return "Short break";
        if ("long".equals(mode)) return "Long break";
        return "Focus session";
    }
    // The notification is informational only. The chime is a separate alarm.
    static String alertChannel(Context c, boolean sound, boolean vibrate) {
        String id = "nightorbit_completion_v3";
        NotificationChannel n = new NotificationChannel(id, "Session completion",
            NotificationManager.IMPORTANCE_LOW);
        n.setDescription("Optional silent notification when a focus or break session finishes.");
        n.enableVibration(false);
        n.setSound(null, null);
        n.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        notifications(c).createNotificationChannel(n);
        return id;
    }
    static boolean alertChannelEnabled(Context c, boolean sound, boolean vibrate) {
        NotificationChannel channel = notifications(c).getNotificationChannel(alertChannel(c, sound, vibrate));
        return channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }
    private static void showRunning(Context c, long end, String mode) {
        if (!canNotify(c)) return;
        NotificationChannel channel = new NotificationChannel(RUNNING_CHANNEL,
            "Running timer", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Countdown visible while a focus or break session is running.");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        notifications(c).createNotificationChannel(channel);
        try {
            Notification n = new Notification.Builder(c, RUNNING_CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(label(mode) + " running")
                .setContentText("NightOrbit · tap to open")
                .setContentIntent(open(c))
                .setWhen(end).setShowWhen(true).setUsesChronometer(true)
                .setChronometerCountDown(true).setOngoing(true).setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_STATUS).build();
            notifications(c).notify(RUNNING_ID, n);
        } catch (SecurityException ignored) {}
    }
    static synchronized void schedule(Context c, long end, String token, String mode,
                                      boolean sound, boolean vibrate) {
        if (token == null || token.isEmpty() || end <= 0) return;
        SharedPreferences p = prefs(c);
        if (token.equals(p.getString("lastFinished", ""))) return;
        p.edit().putLong("end", end).putString("token", token).putString("mode", mode)
            .putBoolean("sound", sound).putBoolean("vibrate", vibrate).commit();
        reschedule(c);
    }
    static synchronized void reschedule(Context c) {
        Context app = c.getApplicationContext();
        SharedPreferences p = prefs(app);
        long end = p.getLong("end", 0);
        if (end <= 0) return;
        String token = p.getString("token", "");
        if (token.isEmpty()) return;
        cancelCheck();
        alarms(app).cancel(intent(app));
        if (end <= System.currentTimeMillis()) { finish(app, token, true); return; }
        // A process-local check is prompt while Android keeps the process awake.
        // AlarmManager remains the source of background/lock-screen delivery.
        inProcessCheck = () -> {
            synchronized (TimerAlarm.class) {
                SharedPreferences latest = prefs(app);
                if (!token.equals(latest.getString("token", ""))) return;
                // Leave background completion to the wake-up alarm broadcast.
                if (!MainActivity.isAppVisible()) return;
                if (latest.getLong("end", 0) <= System.currentTimeMillis()) finish(app, token);
                else reschedule(app);
            }
        };
        MAIN.postDelayed(inProcessCheck, Math.max(1, end - System.currentTimeMillis()));
        if (exact(app)) {
            try {
                alarms(app).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, intent(app));
            } catch (SecurityException ignored) {
                alarms(app).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, intent(app));
            }
        } else alarms(app).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, intent(app));
        showRunning(app, end, p.getString("mode", "focus"));
    }
    private static void cancelCheck() {
        if (inProcessCheck != null) MAIN.removeCallbacks(inProcessCheck);
        inProcessCheck = null;
    }
    static synchronized void cancel(Context c) {
        cancelCheck();
        alarms(c).cancel(intent(c));
        prefs(c).edit().remove("end").remove("token").commit();
        notifications(c).cancel(RUNNING_ID);
    }
    static synchronized void finish(Context c, String token) { finish(c, token, false); }
    private static synchronized void finish(Context c, String token, boolean recovered) {
        finish(c, token, recovered, () -> {});
    }
    private static synchronized void finish(Context c, String token, boolean recovered, Runnable done) {
        SharedPreferences p = prefs(c);
        if (token == null || token.isEmpty() || token.equals(p.getString("lastFinished", ""))
                || !token.equals(p.getString("token", ""))) { done.run(); return; }
        long end = p.getLong("end", 0);
        if (end <= 0 || end > System.currentTimeMillis()) { done.run(); return; }
        String mode = p.getString("mode", "focus");
        boolean sound = p.getBoolean("sound", true), vibration = p.getBoolean("vibrate", true);
        p.edit().putString("lastFinished", token).remove("end").remove("token").commit();
        cancelCheck();
        alarms(c).cancel(intent(c));
        notifications(c).cancel(RUNNING_ID);
        // An old timer restored after a long power-off should be recorded, not ring hours later.
        if (!recovered || System.currentTimeMillis() - end <= LATE_ALERT_LIMIT)
            postAlert(c, mode, sound, vibration, false, done);
        else done.run();
    }
    /** The WebView also detects expiry when visible; the token makes both paths idempotent. */
    static synchronized void finishFromUi(Context c, String token, long end, String mode,
                                         boolean sound, boolean vibrate) {
        if (token == null || token.isEmpty() || end <= 0 || end > System.currentTimeMillis()) return;
        SharedPreferences p = prefs(c);
        if (token.equals(p.getString("lastFinished", ""))) return;
        String pending = p.getString("token", "");
        if (token.equals(pending)) { finish(c, token, true); return; }
        if (!pending.isEmpty()) return; // Newer session already scheduled.
        p.edit().putString("lastFinished", token).commit();
        if (System.currentTimeMillis() - end <= LATE_ALERT_LIMIT)
            postAlert(c, mode, sound, vibrate, false);
    }
    private static void postAlert(Context c, String mode, boolean sound, boolean vibrate, boolean test) {
        postAlert(c, mode, sound, vibrate, test, () -> {});
    }
    private static void postAlert(Context c, String mode, boolean sound, boolean vibrate,
                                  boolean test, Runnable done) {
        // Never gate the timer signal on notification permission.
        CompletionChime.play(c, sound, vibrate, done);
        if (!canNotify(c)) return;
        String channel = alertChannel(c, sound, vibrate);
        try {
            Notification n = new Notification.Builder(c, channel)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(test ? "NightOrbit test alert" : label(mode) + " complete")
                .setContentText(test ? "Check that your device plays the alarm tone." :
                    ("focus".equals(mode) ? "Nice work. Take a moment to unwind." : "Ready when you are."))
                .setAutoCancel(true).setContentIntent(open(c))
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_REMINDER).build();
            notifications(c).notify(test ? TEST_ID : COMPLETE_ID, n);
        } catch (SecurityException ignored) {}
    }
    static void test(Context c, boolean sound, boolean vibration) { postAlert(c, "focus", sound, vibration, true); }
    @Override public void onReceive(Context c, Intent i) {
        SharedPreferences p = prefs(c);
        long end = p.getLong("end", 0);
        if (end > 0 && end <= System.currentTimeMillis()) {
            // Keep the alarm broadcast alive for the short asynchronous playback.
            final PendingResult pending = goAsync();
            finish(c, p.getString("token", ""), false, pending::finish);
        } else if (end > 0) reschedule(c);
    }
}
