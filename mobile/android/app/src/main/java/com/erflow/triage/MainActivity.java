package com.erflow.triage;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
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

    private static final int LIGHT_BAR_BG = Color.parseColor("#FFFFFF");
    private static final int DARK_BAR_BG = Color.parseColor("#111827");
    private static volatile boolean currentDarkTheme = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ExternalBrowserPlugin.class);
        registerPlugin(SystemBarsPlugin.class);
        super.onCreate(savedInstanceState);

        int nightMask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        currentDarkTheme = (nightMask == Configuration.UI_MODE_NIGHT_YES);

        setupEdgeToEdgeWebViewMargins();
        applySystemBarsTheme(currentDarkTheme);
        enableWebViewAutofill();
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemBarsTheme(currentDarkTheme);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            ViewCompat.requestApplyInsets(this.bridge.getWebView());
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applySystemBarsTheme(currentDarkTheme);
        }
    }

    /**
     * Reads Android's system status_bar_height dimension as an immediate frame-0 fallback
     * so the WebView never overlaps the notch, clock, date, or battery on any Android ROM.
     */
    private int getFallbackStatusBarHeight() {
        int resId = getResources().getIdentifier("status_bar_height", "dimen", "android");
        if (resId > 0) {
            return getResources().getDimensionPixelSize(resId);
        }
        return Math.round(32 * getResources().getDisplayMetrics().density);
    }

    /**
     * Applies exact WindowInsets margins directly onto CapacitorWebView for status bar,
     * camera notch/display cutout, navigation bar, and on-screen IME keyboard across
     * Android 7 through Android 16 (MIUI/HyperOS, One UI, Pixel).
     */
    private void setupEdgeToEdgeWebViewMargins() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        int fallbackTop = getFallbackStatusBarHeight();

        // Pre-apply safe top margin immediately before first layout pass
        ViewGroup.LayoutParams rawLp = webView.getLayoutParams();
        if (rawLp instanceof ViewGroup.MarginLayoutParams) {
            ViewGroup.MarginLayoutParams initMlp = (ViewGroup.MarginLayoutParams) rawLp;
            if (initMlp.topMargin < fallbackTop) {
                initMlp.topMargin = fallbackTop;
                webView.setLayoutParams(initMlp);
            }
        }

        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());

            int topMargin = Math.max(bars.top, fallbackTop);
            int bottomMargin = Math.max(bars.bottom, ime.bottom);

            ViewGroup.LayoutParams lp = view.getLayoutParams();
            if (lp instanceof ViewGroup.MarginLayoutParams) {
                ViewGroup.MarginLayoutParams mlp = (ViewGroup.MarginLayoutParams) lp;
                if (
                    mlp.topMargin != topMargin ||
                    mlp.bottomMargin != bottomMargin ||
                    mlp.leftMargin != bars.left ||
                    mlp.rightMargin != bars.right
                ) {
                    mlp.topMargin = topMargin;
                    mlp.bottomMargin = bottomMargin;
                    mlp.leftMargin = bars.left;
                    mlp.rightMargin = bars.right;
                    view.setLayoutParams(mlp);
                }
            }
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(webView);
    }

    /**
     * Dynamically styles the status bar / notch area and navigation bar to match Light vs Dark theme:
     * - Light theme: white background (#FFFFFF) with BLACK status bar text & icons
     * - Dark theme: dark navy background (#111827) with WHITE status bar text & icons
     */
    @SuppressWarnings("deprecation")
    public void applySystemBarsTheme(boolean isDark) {
        currentDarkTheme = isDark;
        int barBg = isDark ? DARK_BAR_BG : LIGHT_BAR_BG;
        boolean useDarkIcons = !isDark;

        Window window = getWindow();
        View decorView = window.getDecorView();

        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(barBg);
        window.setNavigationBarColor(barBg);

        decorView.setBackgroundColor(barBg);
        View rootContent = findViewById(android.R.id.content);
        if (rootContent != null) {
            rootContent.setBackgroundColor(barBg);
        }
        if (this.bridge != null && this.bridge.getWebView() != null && this.bridge.getWebView().getParent() instanceof View) {
            ((View) this.bridge.getWebView().getParent()).setBackgroundColor(barBg);
        }

        WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, decorView);
        if (ctrl != null) {
            ctrl.setAppearanceLightStatusBars(useDarkIcons);
            ctrl.setAppearanceLightNavigationBars(useDarkIcons);
        }

        // Legacy compat flag for Android 6-10 OEM ROMs (MIUI / EMUI / One UI)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            int vis = decorView.getSystemUiVisibility();
            if (useDarkIcons) {
                vis |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vis |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            } else {
                vis &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vis &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            }
            decorView.setSystemUiVisibility(vis);
        }
    }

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
     * Native plugin allowing JS applyTheme() to update Android notch/status-bar background
     * and black/white system icons instantaneously when switching Light <-> Dark themes.
     */
    @CapacitorPlugin(name = "SystemBars")
    public static class SystemBarsPlugin extends Plugin {

        @PluginMethod
        public void setTheme(PluginCall call) {
            boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", false));
            if (getActivity() instanceof MainActivity) {
                MainActivity act = (MainActivity) getActivity();
                act.runOnUiThread(() -> {
                    act.applySystemBarsTheme(isDark);
                    call.resolve();
                });
            } else {
                call.resolve();
            }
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
