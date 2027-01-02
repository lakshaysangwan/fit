package dev.lakshaysangwan.fit;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The few things the page needs from the window around it. */
@CapacitorPlugin(name = "Fit")
public class FitPlugin extends Plugin {

    /** A link that opened the app, until the page takes it. Emailed links hold a secret, so it is handed over once and never logged. */
    private String link;

    @Override
    public void load() {
        Intent intent = getActivity().getIntent();
        // Opening the app from the recent apps brings back the old intent, with a link that has been used.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) keep(intent);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (keep(intent)) notifyListeners("link", new JSObject());
    }

    /** The public pages are on the website only. They have the app's own address, so without this the app would open itself. */
    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (!"https".equals(url.getScheme()) || !"fit.lakshaysangwan.dev".equals(url.getHost())) return null;
        if (!"/privacy".equals(url.getPath()) && !"/delete-account".equals(url.getPath())) return null;
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException e) {
            // No browser on this phone. Staying here is better than closing.
        }
        return true;
    }

    private boolean keep(Intent intent) {
        Uri url = intent.getData();
        if (!Intent.ACTION_VIEW.equals(intent.getAction()) || url == null) return false;
        link = url.toString();
        return true;
    }

    @PluginMethod
    public void takeLink(PluginCall call) {
        JSObject answer = new JSObject();
        if (link != null) answer.put("url", link);
        link = null;
        // When Android restarts the activity, for example after running out of memory, it must not find the link again.
        getActivity().runOnUiThread(() -> getActivity().setIntent(new Intent(Intent.ACTION_MAIN)));
        call.resolve(answer);
    }

    /** Matches the system bars and the space behind the page to the page itself, which can differ from the phone's own mode. */
    @PluginMethod
    public void setTheme(PluginCall call) {
        boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark"));
        int color = Color.parseColor(call.getString("color", "#000000"));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            bars.setAppearanceLightStatusBars(!isDark);
            bars.setAppearanceLightNavigationBars(!isDark);
            window.getDecorView().setBackgroundColor(color);
            getBridge().getWebView().setBackgroundColor(color);
            call.resolve();
        });
    }

    @PluginMethod
    public void ready(PluginCall call) {
        ((MainActivity) getActivity()).pageIsReady();
        call.resolve();
    }
}
