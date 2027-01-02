package com.erflow.triage;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ExternalBrowserPlugin.class);
        super.onCreate(savedInstanceState);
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
                // Fallback without explicit package restriction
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
