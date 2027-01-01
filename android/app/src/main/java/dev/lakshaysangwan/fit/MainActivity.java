package dev.lakshaysangwan.fit;

import android.os.Bundle;
import android.os.SystemClock;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** If the page cannot start, its own error should be visible rather than the splash screen. */
    private static final long SPLASH_MAX_MS = 3_000;

    private volatile boolean isReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        long hideAt = SystemClock.uptimeMillis() + SPLASH_MAX_MS;
        SplashScreen.installSplashScreen(this).setKeepOnScreenCondition(() -> !isReady && SystemClock.uptimeMillis() < hideAt);
        registerPlugin(FitPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    void pageIsReady() {
        isReady = true;
    }
}
