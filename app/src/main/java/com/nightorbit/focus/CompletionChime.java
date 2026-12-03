package com.nightorbit.focus;

import android.app.NotificationManager;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;

/** Short timer alarm, independent of notification permission and notification volume. */
final class CompletionChime {
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final long TIMEOUT_MS = 6000;
    private static final AudioAttributes ATTRIBUTES = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();

    static void play(Context context, boolean sound, boolean vibration, Runnable done) {
        Context app = context.getApplicationContext();
        // Hold the CPU only while the short alarm is being delivered. Never change
        // the user's volume, notification permission, ringer or DND configuration.
        PowerManager.WakeLock lock = null;
        if (sound || vibration) {
            try {
                PowerManager pm = (PowerManager) app.getSystemService(Context.POWER_SERVICE);
                lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NightOrbit:Completion");
                lock.setReferenceCounted(false);
                lock.acquire(TIMEOUT_MS + 500);
            } catch (RuntimeException e) {
                Log.w("NightOrbit", "Could not hold timer wake lock", e);
            }
        }
        final PowerManager.WakeLock wakeLock = lock;
        MAIN.post(() -> new Playback(app, sound, vibration, wakeLock, done).begin());
    }

    private static final class Playback {
        private final Context app;
        private final boolean sound, vibration;
        private final PowerManager.WakeLock lock;
        private final Runnable done;
        private MediaPlayer player;
        private boolean finished;
        private final Runnable watchdog = this::finish;

        Playback(Context app, boolean sound, boolean vibration, PowerManager.WakeLock lock, Runnable done) {
            this.app = app;
            this.sound = sound;
            this.vibration = vibration;
            this.lock = lock;
            this.done = done;
        }

        void begin() {
            MAIN.postDelayed(watchdog, TIMEOUT_MS);
            try {
                NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
                // Total silence is respected. For other DND modes, the audio
                // framework applies the user's policy to USAGE_ALARM.
                if (nm.getCurrentInterruptionFilter() == NotificationManager.INTERRUPTION_FILTER_NONE) {
                    finish();
                    return;
                }
                if (vibration) {
                    try {
                        Vibrator vibrator = (Vibrator) app.getSystemService(Context.VIBRATOR_SERVICE);
                        if (vibrator != null && vibrator.hasVibrator()) {
                            vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,180,120,240}, -1), ATTRIBUTES);
                        }
                    } catch (RuntimeException e) { Log.w("NightOrbit", "Timer vibration unavailable", e); }
                }
                AudioManager audio = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
                if (!sound || audio == null || audio.getStreamVolume(AudioManager.STREAM_ALARM) == 0) {
                    // Allow the vibration to finish even if audio is disabled.
                    if (vibration) MAIN.postDelayed(this::finish, 650); else finish();
                    return;
                }
                player = new MediaPlayer();
                player.setAudioAttributes(ATTRIBUTES);
                try (AssetFileDescriptor file = app.getResources().openRawResourceFd(R.raw.session_complete)) {
                    player.setDataSource(file.getFileDescriptor(), file.getStartOffset(), file.getLength());
                }
                player.setOnPreparedListener(p -> {
                    if (finished) return;
                    try { p.start(); }
                    catch (RuntimeException e) { Log.w("NightOrbit", "Unable to start timer chime", e); finish(); }
                });
                player.setOnCompletionListener(p -> finish());
                player.setOnErrorListener((p, what, extra) -> {
                    Log.w("NightOrbit", "Timer chime playback error: " + what + "/" + extra);
                    finish();
                    return true;
                });
                player.prepareAsync();
            } catch (Exception e) {
                Log.w("NightOrbit", "Unable to play timer chime", e);
                finish();
            }
        }

        void finish() {
            if (finished) return;
            finished = true;
            MAIN.removeCallbacks(watchdog);
            if (player != null) { player.release(); player = null; }
            try {
                if (lock != null && lock.isHeld()) lock.release();
            } catch (RuntimeException ignored) {}
            done.run();
        }
    }
}
