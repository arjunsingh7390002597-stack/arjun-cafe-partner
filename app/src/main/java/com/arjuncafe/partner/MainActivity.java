package com.arjuncafe.partner;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.graphics.Color;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.os.Build;
import android.widget.Toast;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.util.Base64;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://delicate-star-0bd8.arjunsingh7390002597.workers.dev/";
    private WebView webView;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(17,17,17));
        getWindow().setNavigationBarColor(Color.rgb(17,17,17));
        webView = new WebView(this);
        setContentView(webView);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        webView.addJavascriptInterface(new HomeScreenBridge(), "AndroidHomeScreen");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.setBackgroundColor(Color.rgb(16,16,16));
        if (savedInstanceState == null) webView.loadUrl(APP_URL);
        else webView.restoreState(savedInstanceState);
    }

    private class HomeScreenBridge {
        @JavascriptInterface
        public void addShortcut(String dataUrl) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    Toast.makeText(MainActivity.this, "इस फोन में Home Screen shortcut सुविधा उपलब्ध नहीं है।", Toast.LENGTH_LONG).show();
                    return;
                }
                try {
                    if (dataUrl == null || !dataUrl.startsWith("data:image/")) throw new IllegalArgumentException("Invalid image");
                    int comma = dataUrl.indexOf(',');
                    if (comma < 0) throw new IllegalArgumentException("Invalid image data");
                    byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
                    Bitmap source = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                    if (source == null) throw new IllegalArgumentException("Photo could not be read");
                    int side = 512;
                    Bitmap iconBitmap = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
                    Canvas canvas = new Canvas(iconBitmap);
                    Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
                    float scale = Math.max((float) side / source.getWidth(), (float) side / source.getHeight());
                    int width = Math.round(source.getWidth() * scale);
                    int height = Math.round(source.getHeight() * scale);
                    int left = (side - width) / 2;
                    int top = (side - height) / 2;
                    canvas.drawBitmap(source, null, new Rect(left, top, left + width, top + height), paint);
                    source.recycle();
                    ShortcutManager shortcutManager = getSystemService(ShortcutManager.class);
                    if (shortcutManager == null || !shortcutManager.isRequestPinShortcutSupported()) {
                        Toast.makeText(MainActivity.this, "इस Launcher में Home Screen shortcut की अनुमति नहीं है।", Toast.LENGTH_LONG).show();
                        return;
                    }
                    Intent launchIntent = new Intent(MainActivity.this, MainActivity.class);
                    ShortcutInfo shortcut = new ShortcutInfo.Builder(MainActivity.this, "arjun-cafe-photo-shortcut")
                            .setShortLabel("Arjun Cafe")
                            .setLongLabel("ARJUN CAFE PARTNER")
                            .setIcon(Icon.createWithBitmap(iconBitmap))
                            .setIntent(launchIntent)
                            .build();
                    boolean requested = shortcutManager.requestPinShortcut(shortcut, null);
                    Toast.makeText(MainActivity.this, requested ? "Home Screen पर shortcut जोड़ने की अनुमति दें।" : "फोन ने shortcut request स्वीकार नहीं की।", Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "फोटो shortcut नहीं बन पाया। दूसरी फोटो चुनें।", Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
