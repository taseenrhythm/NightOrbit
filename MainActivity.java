package com.nightorbit.focus;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.IOException;

public class MainActivity extends Activity {
    private WebView web;
    private MediaPlayer player;
    private volatile String playing="";
    private float volume=0.35f;
    private ValueCallback<Uri[]> imageCallback;
    private static final int IMAGE=41, AUDIO=42, NOTIFY=43, EXPORT=44;
    private boolean destroyed=false;
    private static volatile boolean appVisible=false;
    static boolean isAppVisible(){return appVisible;}
    private String exportText;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(9,13,29));
        getWindow().setNavigationBarColor(Color.rgb(9,13,29));
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(9,13,29));
        setContentView(web);
        // Target 35 edge-to-edge: reserve the system bar insets on API 35+.
        if(Build.VERSION.SDK_INT>=35) {
            web.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom); return insets;
            });
            web.requestApplyInsets();
        }
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(false); s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new Bridge(),"Android");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public boolean shouldOverrideUrlLoading(WebView v,String url) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r) {
                String url=r.getUrl().toString();
                if(url.startsWith("file:///android_asset/") || url.startsWith("blob:") || url.startsWith("data:")) return null;
                return new WebResourceResponse("text/plain","UTF-8",new java.io.ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            // WebView does not always supply browser-style confirmation dialogs; make
            // explicitly requested destructive actions work on Android as well.
            @Override public boolean onJsConfirm(WebView v,String url,String message,JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("Confirm",(d,w)->result.confirm())
                    .setNegativeButton("Cancel",(d,w)->result.cancel())
                    .setOnCancelListener(d->result.cancel()).show();
                return true;
            }
            @Override public boolean onJsAlert(WebView v,String url,String message,JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("OK",(d,w)->result.confirm())
                    .setOnCancelListener(d->result.cancel()).show();
                return true;
            }
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params) {
                if(imageCallback!=null) imageCallback.onReceiveValue(null);
                imageCallback=cb;
                try {
                    String type="image/*";
                    for(String accepted:params.getAcceptTypes()) if(accepted.contains("json")||accepted.equals(".json")) type="application/json";
                    Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType(type).addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(i,IMAGE);
                } catch(ActivityNotFoundException e){ imageCallback.onReceiveValue(null); imageCallback=null; }
                return true;
            }
        });
        web.loadUrl("file:///android_asset/index.html");
    }
    private void js(String call) { if(!destroyed && web!=null) web.evaluateJavascript(call,null); }
    private void toast(String msg){ Toast.makeText(this,msg,Toast.LENGTH_SHORT).show(); }
    @Override protected void onResume(){
        super.onResume(); appVisible=true;
        if(web!=null) js("window.nativeRefresh && window.nativeRefresh()");
    }
    @Override protected void onPause(){
        appVisible=false;
        if(web!=null) js("window.nativePersist && window.nativePersist()");
        super.onPause();
    }
    @Override protected void onDestroy(){
        destroyed=true;
        releasePlayer();
        if(imageCallback!=null) imageCallback.onReceiveValue(null);
        if(web!=null){web.removeJavascriptInterface("Android");web.destroy();web=null;}
        super.onDestroy();
    }
    @Override public void onBackPressed(){ if(web!=null) js("window.nativeBack && window.nativeBack()"); else super.onBackPressed(); }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(req==IMAGE&&imageCallback!=null){
            imageCallback.onReceiveValue(uri==null?null:new Uri[]{uri});imageCallback=null;
        }
        if(req==EXPORT){
            if(uri!=null && exportText!=null){
                try(java.io.OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null) throw new IOException("No output stream");
                    out.write(exportText.getBytes(java.nio.charset.StandardCharsets.UTF_8));toast("Export saved");
                }catch(Exception e){toast("Could not save export");}
            }
            exportText=null;
        }
        if(req==AUDIO&&uri!=null){
            try {
                getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
                String name="Imported audio";
                try(android.database.Cursor cursor=getContentResolver().query(uri,null,null,null,null)){
                    if(cursor!=null&&cursor.moveToFirst()){
                        int n=cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                        if(n>=0)name=cursor.getString(n);
                    }
                }
                getSharedPreferences("media",MODE_PRIVATE).edit().putString("uri",uri.toString()).putString("name",name).apply();
                js("window.nativeAudioImported && window.nativeAudioImported("+JSONObject.quote(name)+")");
            } catch(Exception e) { toast("Unable to retain that audio file. Try a local music file."); }
        }
    }
    @Override public void onRequestPermissionsResult(int r,String[] perm,int[] results){
        super.onRequestPermissionsResult(r,perm,results); js("window.nativeRefresh && window.nativeRefresh()");
    }
    private void releasePlayer(){ if(player!=null){player.release();player=null;}playing=""; }
    private void startTrack(String track){
        try {
            getSharedPreferences("media",MODE_PRIVATE).edit().putBoolean("externalSelected",false).apply();
            if(track.equals(playing)&&player!=null){if(!player.isPlaying())player.start();return;}
            releasePlayer(); player=new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            if(track.equals("custom")){
                String u=getSharedPreferences("media",MODE_PRIVATE).getString("uri","");
                if(u.isEmpty()) throw new IOException("Choose an audio file first");
                player.setDataSource(this,Uri.parse(u));
            }else{
                if(!track.equals("rain")&&!track.equals("cosmic")&&!track.equals("ocean"))throw new IOException("Unknown track");
                try(android.content.res.AssetFileDescriptor fd=getAssets().openFd("audio/"+track+".wav")){
                    player.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());
                }
            }
            player.setLooping(true); player.setVolume(volume,volume);
            player.setOnErrorListener((p,w,e)->{releasePlayer();js("window.nativeAudioError && window.nativeAudioError()");return true;});
            player.prepare(); player.start(); playing=track;
            js("window.nativeRefresh && window.nativeRefresh()");
        }catch(Exception e){releasePlayer();toast("Can't play this audio. Choose another file.");js("window.nativeAudioError && window.nativeAudioError()");}
    }
    private class Bridge {
        @JavascriptInterface public void scheduleAlarm(long end,String token,String mode,boolean sound,boolean vibrate) {TimerAlarm.schedule(MainActivity.this,end,token,mode,sound,vibrate);}
        @JavascriptInterface public void cancelAlarm(){TimerAlarm.cancel(MainActivity.this);}
        @JavascriptInterface public void finishAlarm(String token,long end,String mode,boolean sound,boolean vibrate){
            TimerAlarm.finishFromUi(MainActivity.this,token,end,mode,sound,vibrate);
        }
        @JavascriptInterface public boolean appVisible(){return MainActivity.isAppVisible();}
        @JavascriptInterface public String loadState(){return LocalStateStore.read(MainActivity.this);}
        @JavascriptInterface public boolean saveState(String json){return LocalStateStore.write(MainActivity.this,json);}
        @JavascriptInterface public void testAlert(boolean sound,boolean vibrate){
            runOnUiThread(()->TimerAlarm.test(MainActivity.this,sound,vibrate));
        }
        @JavascriptInterface public boolean alertChannelEnabled(boolean sound,boolean vibrate){
            return TimerAlarm.alertChannelEnabled(MainActivity.this,sound,vibrate);
        }
        @JavascriptInterface public void openAlertSettings(boolean sound,boolean vibrate){runOnUiThread(()->{
            try { startActivity(new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName())
                    .putExtra(Settings.EXTRA_CHANNEL_ID,TimerAlarm.alertChannel(MainActivity.this,sound,vibrate))); }
            catch(Exception e){toast("Check NightOrbit notifications in Android settings.");}
        });}
        @JavascriptInterface public void pauseExternalMedia(){runOnUiThread(()->{
            // Only send an explicit PAUSE, never PLAY_PAUSE or PLAY. We do not request
            // access to others' notifications or inspect the current media session.
            if(!getSharedPreferences("media",MODE_PRIVATE).getBoolean("externalSelected",false)) return;
            if(!playing.isEmpty()) return;
            try {
                AudioManager audio=(AudioManager)getSystemService(AUDIO_SERVICE);
                if(audio!=null && audio.isMusicActive()){
                    audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_MEDIA_PAUSE));
                    audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP,KeyEvent.KEYCODE_MEDIA_PAUSE));
                }
            } catch(Exception ignored) {}
        });}
        @JavascriptInterface public boolean exactAlarms(){return TimerAlarm.exact(MainActivity.this);}
        @JavascriptInterface public boolean notifications(){return TimerAlarm.canNotify(MainActivity.this);}
        @JavascriptInterface public void requestNotifications(){runOnUiThread(()->{
            if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY);
            else if(!notifications()) startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
        });}
        @JavascriptInterface public void requestExactAlarms(){runOnUiThread(()->{
            if(Build.VERSION.SDK_INT>=31&&!exactAlarms()){
                try{startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}catch(Exception e){toast("Enable alarms in Android settings.");}
            }
        });}
        @JavascriptInterface public void keepScreen(boolean on){runOnUiThread(()->{if(on)getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});}
        @JavascriptInterface public void exportFile(String name,String mime,String data){runOnUiThread(()->{
            if(!name.equals("nightorbit-backup.json")&&!name.equals("nightorbit-sessions.csv"))return;
            if(data.length()>12000000){toast("Export is too large.");return;}
            exportText=data;
            try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(mime).addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,name),EXPORT);}
            catch(Exception e){exportText=null;toast("No file picker found.");}
        });}
        @JavascriptInterface public void chooseAudio(){runOnUiThread(()->{
            try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("audio/*").addCategory(Intent.CATEGORY_OPENABLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION),AUDIO);}
            catch(Exception e){toast("No file picker found.");}
        });}
        @JavascriptInterface public void clearImportedAudio(){runOnUiThread(()->{
            releasePlayer();String u=getSharedPreferences("media",MODE_PRIVATE).getString("uri","");
            if(!u.isEmpty())try{getContentResolver().releasePersistableUriPermission(Uri.parse(u),Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
            getSharedPreferences("media",MODE_PRIVATE).edit().clear().apply();js("window.nativeRefresh && window.nativeRefresh()");
        });}
        @JavascriptInterface public String audioName(){return getSharedPreferences("media",MODE_PRIVATE).getString("name","");}
        @JavascriptInterface public void playAudio(String track){runOnUiThread(()->startTrack(track));}
        @JavascriptInterface public void stopAudio(){runOnUiThread(()->{releasePlayer();js("window.nativeRefresh && window.nativeRefresh()");});}
        @JavascriptInterface public void setVolume(float level){runOnUiThread(()->{volume=Math.max(0,Math.min(1,level));if(player!=null)player.setVolume(volume,volume);});}
        @JavascriptInterface public String playing(){return playing;}
        @JavascriptInterface public void openMusic(String url,String provider){runOnUiThread(()->{
            Uri u=Uri.parse(url);String h=u.getHost();
            if(!"https".equals(u.getScheme())||h==null||u.getUserInfo()!=null||u.getPort()!=-1){toast("Invalid link");return;}
            h=h.toLowerCase(java.util.Locale.ROOT);String pkg;
            if(provider.equals("youtube")&&(h.equals("youtube.com")||h.equals("www.youtube.com")||h.equals("m.youtube.com")||h.equals("music.youtube.com")||h.equals("youtu.be")))pkg="com.brave.browser";
            else if(provider.equals("soundcloud")&&(h.equals("soundcloud.com")||h.equals("www.soundcloud.com")||h.equals("m.soundcloud.com")||h.equals("on.soundcloud.com")))pkg="com.soundcloud.android";
            else {toast("Only SoundCloud and YouTube links are supported.");return;}
            Intent intent=new Intent(Intent.ACTION_VIEW,u).setPackage(pkg);
            try{
                startActivity(intent);
                getSharedPreferences("media",MODE_PRIVATE).edit().putBoolean("externalSelected",true).apply();
            }catch(ActivityNotFoundException e){
                try{
                    startActivity(new Intent(Intent.ACTION_VIEW,u));
                    getSharedPreferences("media",MODE_PRIVATE).edit().putBoolean("externalSelected",true).apply();
                }catch(ActivityNotFoundException noBrowser){toast("Install a browser or music app first.");}
            }
        });}
        @JavascriptInterface public void exit(){runOnUiThread(()->moveTaskToBack(true));}
    }
}
