package com.jadeglide.arrowpuzzle;

import android.app.Dialog;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;

import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final long MIN_SPLASH_MS = 1200L;
    private static final long MAX_SPLASH_MS = 6500L;
    private static final long FADE_OUT_MS = 380L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Dialog splashDialog;
    private FrameLayout splashRoot;
    private long splashShownAtMs;
    private boolean splashDismissStarted = false;

    private final Runnable dismissRunnable = this::fadeOutAndDismissSplash;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setOnExitAnimationListener(splashScreenView -> splashScreenView.remove());
        super.onCreate(savedInstanceState);

        showFullScreenSplash();

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.addJavascriptInterface(new SplashJsBridge(), "AndroidSplash");
        }

        mainHandler.postDelayed(dismissRunnable, MAX_SPLASH_MS);
    }

    private void showFullScreenSplash() {
        splashShownAtMs = SystemClock.elapsedRealtime();

        Dialog dialog = new Dialog(this, R.style.AppTheme_FullScreenSplashDialog);
        dialog.setCancelable(false);
        dialog.setCanceledOnTouchOutside(false);

        FrameLayout root = new FrameLayout(this);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        root.setBackgroundColor(Color.parseColor("#CFE5DC"));

        ImageView imageView = new ImageView(this);
        imageView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        imageView.setImageResource(R.drawable.splash);
        imageView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        imageView.setAdjustViewBounds(false);
        root.addView(imageView);

        dialog.setContentView(root);

        Window window = dialog.getWindow();
        if (window != null) {
            window.setLayout(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
            );
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            WindowCompat.setDecorFitsSystemWindows(window, false);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(lp);
            }

            WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, window.getDecorView());
            if (controller != null) {
                controller.setAppearanceLightStatusBars(true);
                controller.setAppearanceLightNavigationBars(true);
            }
        }

        splashRoot = root;
        splashDialog = dialog;
        dialog.show();
    }

    private void scheduleSplashDismiss() {
        mainHandler.post(() -> {
            if (splashDismissStarted) {
                return;
            }
            long elapsed = SystemClock.elapsedRealtime() - splashShownAtMs;
            long remaining = Math.max(0L, MIN_SPLASH_MS - elapsed);
            mainHandler.removeCallbacks(dismissRunnable);
            mainHandler.postDelayed(dismissRunnable, remaining);
        });
    }

    private void fadeOutAndDismissSplash() {
        if (splashDismissStarted) {
            return;
        }
        splashDismissStarted = true;
        mainHandler.removeCallbacks(dismissRunnable);

        if (splashDialog == null || !splashDialog.isShowing()) {
            splashDialog = null;
            splashRoot = null;
            return;
        }

        if (splashRoot != null && !isFinishing() && !isDestroyed()) {
            splashRoot.animate()
                    .alpha(0f)
                    .setDuration(FADE_OUT_MS)
                    .setInterpolator(new DecelerateInterpolator())
                    .withEndAction(this::dismissSplashImmediately)
                    .start();
        } else {
            dismissSplashImmediately();
        }
    }

    private void dismissSplashImmediately() {
        if (splashDialog != null) {
            try {
                if (splashDialog.isShowing()) {
                    splashDialog.dismiss();
                }
            } catch (IllegalArgumentException ignored) {
                // Activity window may already be detached.
            }
            splashDialog = null;
            splashRoot = null;
        }
    }

    @Override
    public void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        dismissSplashImmediately();
        super.onDestroy();
    }

    private final class SplashJsBridge {
        @JavascriptInterface
        public void onAppReady() {
            scheduleSplashDismiss();
        }
    }
}
