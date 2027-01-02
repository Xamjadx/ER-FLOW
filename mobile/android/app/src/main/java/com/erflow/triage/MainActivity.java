package com.erflow.triage;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

public class MainActivity extends BridgeActivity {

    private static final int STATUS_BAR_BG = Color.parseColor("#0F172A");

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ExternalBrowserPlugin.class);
        super.onCreate(savedInstanceState);

        applySystemBarInsetsAndColors();
        enableWebViewAutofill();
    }

    @Override
    public void onResume() {
        super.onResume();
        View rootContent = findViewById(android.R.id.content);
        if (rootContent != null) {
            ViewCompat.requestApplyInsets(rootContent);
        }
    }

    /**
     * Enforces safe padding below the status bar, camera notch/cutout, and above
     * the navigation bar / on-screen IME keyboard — required on Android 15+ (SDK 35)
     * where forced edge-to-edge ignores legacy StatusBar overlaysWebView=false.
     */
    private void applySystemBarInsetsAndColors() {
        Window window = getWindow();
        View decorView = window.getDecorView();
        decorView.setBackgroundColor(STATUS_BAR_BG);

        WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, decorView);
        if (ctrl != null) {
            // White status bar & nav bar icons on clinical dark navy background
            ctrl.setAppearanceLightStatusBars(false);
            ctrl.setAppearanceLightNavigationBars(false);
        }

        View rootContent = findViewById(android.R.id.content);
        if (rootContent != null) {
            rootContent.setBackgroundColor(STATUS_BAR_BG);
            ViewCompat.setOnApplyWindowInsetsListener(rootContent, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomPad = Math.max(bars.bottom, ime.bottom);
                view.setPadding(bars.left, bars.top, bars.right, bottomPad);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(rootContent);
        }
    }

    /**
     * Explicitly opts the Capacitor WebView into Android Autofill Framework
     * (Google Autofill / Gboard email suggestions / Samsung Pass).
     */
    @SuppressWarnings("deprecation")
    private void enableWebViewAutofill() {
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                webView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_YES);
            }
            webView.getSettings().setSaveFormData(true);
        }
    }

    /**
     * Opens an HTTPS URL directly in the user's real external browser (e.g., Chrome)
     * instead of Chrome Custom Tabs' BrowserControllerActivity, preventing premature
     * window dismissal during Google OAuth popups/redirects.
     */
    @CapacitorPlugin(name = "ExternalBrowser")
    public static class ExternalBrowserPlugin extends Plugin {

        @PluginMethod
        public void openExternalUrl(PluginCall call) {
            String url = call.getString("url");
            if (url == null || url.trim().isEmpty()) {
                call.reject("URL is required");
                return;
            }
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

                // Resolve the default web browser so our own App Link filter never intercepts mobile-auth.html
                PackageManager pm = getContext().getPackageManager();
                String myPkg = getContext().getPackageName();
                Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com"));
                probe.addCategory(Intent.CATEGORY_BROWSABLE);
                ResolveInfo resolved = pm.resolveActivity(probe, PackageManager.MATCH_DEFAULT_ONLY);
                String browserPkg = (resolved != null && resolved.activityInfo != null) ? resolved.activityInfo.packageName : null;

                if (browserPkg != null && !browserPkg.equals(myPkg) && !browserPkg.equals("android")) {
                    intent.setPackage(browserPkg);
                } else {
                    String[] candidates = {
                        "com.android.chrome",
                        "com.sec.android.app.sbrowser",
                        "org.mozilla.firefox",
                        "com.microsoft.emmx",
                        "com.opera.browser"
                    };
                    for (String pkg : candidates) {
                        try {
                            pm.getPackageInfo(pkg, 0);
                            intent.setPackage(pkg);
                            break;
                        } catch (PackageManager.NameNotFoundException ignored) {}
                    }
                }

                getContext().startActivity(intent);
                call.resolve();
            } catch (Exception ex) {
                try {
                    Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(fallback);
                    call.resolve();
                } catch (Exception ex2) {
                    call.reject("Could not open external browser: " + ex2.getMessage());
                }
            }
        }
    }
}
