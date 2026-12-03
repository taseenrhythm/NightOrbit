package com.nightorbit.focus;

import android.content.Context;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** An atomic, app-private snapshot. The WebView's original localStorage remains a fallback. */
final class LocalStateStore {
    private static final int LIMIT = 12 * 1024 * 1024;
    private static final String NAME = "nightorbit_state.json";
    private static AtomicFile file(Context context) {
        return new AtomicFile(new File(context.getFilesDir(), NAME));
    }
    static synchronized String read(Context context) {
        try (FileInputStream input = file(context).openRead();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            int n;
            while ((n = input.read(buffer)) != -1) {
                if (output.size() + n > LIMIT) return "";
                output.write(buffer, 0, n);
            }
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            return "";
        }
    }
    static synchronized boolean write(Context context, String json) {
        if (json == null || json.length() > LIMIT) return false;
        AtomicFile atomic = file(context);
        FileOutputStream stream = null;
        try {
            byte[] data = json.getBytes(StandardCharsets.UTF_8);
            if (data.length > LIMIT) return false;
            new JSONObject(json); // Reject invalid serialized state.
            stream = atomic.startWrite();
            stream.write(data);
            atomic.finishWrite(stream);
            return true;
        } catch (Exception ignored) {
            if (stream != null) atomic.failWrite(stream);
            return false;
        }
    }
}
