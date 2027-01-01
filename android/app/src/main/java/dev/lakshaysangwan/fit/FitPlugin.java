package dev.lakshaysangwan.fit;

import android.graphics.Color;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The few things the page needs from the window around it. */
@CapacitorPlugin(name = "Fit")
public class FitPlugin extends Plugin {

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
