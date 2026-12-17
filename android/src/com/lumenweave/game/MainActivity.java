/* Lumenweave — minimal WebView host.
   Serves the game straight from the APK assets over a fake https origin
   (https://lumenweave.local/) so ES modules, import maps and fetch all
   behave exactly like on a real web server — no file:// CORS surprises. */

package com.lumenweave.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends Activity {

    private static final String ORIGIN = "https://lumenweave.local";
    private WebView web;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // lets the desktop Chrome inspect the WebView remotely (chrome://inspect)
        WebView.setWebContentsDebuggingEnabled(true);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        web.setBackgroundColor(0xFF0B0E22); // indigo-deep, no white flash

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return serve(req.getUrl().toString());
            }
        });

        setContentView(web);
        web.loadUrl(ORIGIN + "/index.html");
    }

    /** Map https://lumenweave.local/<path> onto assets/<path>. */
    private WebResourceResponse serve(String url) {
        if (!url.startsWith(ORIGIN + "/")) return null;
        String path = url.substring(ORIGIN.length());
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        if (path.isEmpty()) path = "/index.html";
        try {
            InputStream is = getAssets().open(path.substring(1));
            String mime = mime(path);
            String encoding = mime.startsWith("text/") || mime.endsWith("javascript")
                    || mime.endsWith("json") || mime.endsWith("svg+xml") ? "utf-8" : null;
            return new WebResourceResponse(mime, encoding, is);
        } catch (IOException e) {
            return null; // let the WebView handle it (404 page)
        }
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".woff")) return "font/woff";
        if (path.endsWith(".mp3")) return "audio/mpeg";
        if (path.endsWith(".ogg")) return "audio/ogg";
        return "application/octet-stream";
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause(); // pauses the WebAudio context too
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}