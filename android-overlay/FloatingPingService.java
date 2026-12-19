package com.mlbb.serverping;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class FloatingPingService extends Service {
    public static final String CHANNEL_ID = "mlbb_ping_overlay_channel";
    public static final int NOTIF_ID = 4109;
    public static final String ACTION_STOP = "com.mlbb.serverping.STOP_OVERLAY";
    public static final String EXTRA_CODE = "server_code";
    public static final String EXTRA_NAME = "server_name";
    public static final String EXTRA_HOST = "server_host";
    public static final String EXTRA_MINIMIZED = "minimized";

    public static volatile boolean isRunning = false;

    private WindowManager windowManager;
    private WindowManager.LayoutParams params;
    private LinearLayout rootContainer;
    private LinearLayout bubbleView;
    private LinearLayout panelView;

    private TextView bubblePingText;
    private TextView bubbleCodeText;
    private TextView panelTitleText;
    private TextView panelMainPingText;
    private TextView[] rowCodeViews;
    private TextView[] rowPingViews;

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private ScheduledExecutorService scheduler;

    private boolean isMinimized = true;
    private String pinnedCode = "ID-JKT";
    private String pinnedName = "Indonesia";
    private String pinnedHost = "dynamodb.ap-southeast-3.amazonaws.com";

    private static class ServerTarget {
        final String code;
        final String label;
        final String host;
        ServerTarget(String code, String label, String host) {
            this.code = code;
            this.label = label;
            this.host = host;
        }
    }

    private final ServerTarget[] topTargets = new ServerTarget[] {
        new ServerTarget("ID-JKT", "Indonesia", "dynamodb.ap-southeast-3.amazonaws.com"),
        new ServerTarget("SG-SIN", "Singapura", "dynamodb.ap-southeast-1.amazonaws.com"),
        new ServerTarget("MY-KUL", "Malaysia", "dynamodb.ap-southeast-5.amazonaws.com"),
        new ServerTarget("PH-MNL", "Filipina", "dynamodb.ap-east-1.amazonaws.com")
    };

    private int dp(int val) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, val, getResources().getDisplayMetrics()
        ));
    }

    private GradientDrawable roundedBg(String fillHex, String strokeHex, int strokeDp, int radiusDp) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(fillHex));
        bg.setCornerRadius(dp(radiusDp));
        if (strokeHex != null && strokeDp > 0) {
            bg.setStroke(dp(strokeDp), Color.parseColor(strokeHex));
        }
        return bg;
    }

    private int pingColor(int ms) {
        if (ms < 0) return Color.parseColor("#94A3B8");
        if (ms < 65) return Color.parseColor("#4ADE80");
        if (ms <= 130) return Color.parseColor("#FBBF24");
        return Color.parseColor("#F87171");
    }

    private int measureTcpPing(String host) {
        Socket socket = null;
        try {
            long start = System.nanoTime();
            socket = new Socket();
            socket.connect(new InetSocketAddress(host, 443), 2200);
            long elapsedMs = (System.nanoTime() - start) / 1_000_000L;
            return (int) Math.max(1L, elapsedMs);
        } catch (Exception e) {
            return -1;
        } finally {
            if (socket != null) {
                try { socket.close(); } catch (Exception ignored) {}
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        isRunning = true;
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createNotificationChannel();
        startForegroundSafe();
        buildOverlayViews();
        attachOverlay();
        startPingLoop();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            if (ACTION_STOP.equals(intent.getAction())) {
                stopSelf();
                return START_NOT_STICKY;
            }
            String c = intent.getStringExtra(EXTRA_CODE);
            String n = intent.getStringExtra(EXTRA_NAME);
            String h = intent.getStringExtra(EXTRA_HOST);
            if (c != null && !c.isEmpty()) pinnedCode = c;
            if (n != null && !n.isEmpty()) pinnedName = n;
            if (h != null && !h.isEmpty()) pinnedHost = h;
            if (intent.hasExtra(EXTRA_MINIMIZED)) {
                setMinimized(intent.getBooleanExtra(EXTRA_MINIMIZED, true));
            }
            updateHeaderText();
            triggerSingleProbeNow();
        }
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "MLBB Server Ping Overlay",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Menampilkan ping MLBB secara melayang di atas aplikasi lain.");
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }

    private void startForegroundSafe() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent contentPending = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        Intent stopIntent = new Intent(this, FloatingPingService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(this, 1, stopIntent, piFlags);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("MLBB SERVER PING Aktif")
            .setContentText("Overlay melayang memantau latensi server secara live")
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(contentPending)
            .addAction(0, "Tutup HUD", stopPending)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, notif);
        }
    }

    private void buildOverlayViews() {
        rootContainer = new LinearLayout(this);
        rootContainer.setOrientation(LinearLayout.VERTICAL);

        // ---- MINIMIZED BUBBLE ----
        bubbleView = new LinearLayout(this);
        bubbleView.setOrientation(LinearLayout.HORIZONTAL);
        bubbleView.setGravity(Gravity.CENTER_VERTICAL);
        bubbleView.setPadding(dp(12), dp(8), dp(12), dp(8));
        bubbleView.setBackground(roundedBg("#E60E131B", "#F5A623", 1, 24));

        bubblePingText = new TextView(this);
        bubblePingText.setText("-- ms");
        bubblePingText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        bubblePingText.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        bubblePingText.setTextColor(Color.parseColor("#F1F5F9"));
        bubbleView.addView(bubblePingText);

        View sep = new View(this);
        LinearLayout.LayoutParams sepLp = new LinearLayout.LayoutParams(dp(1), dp(14));
        sepLp.setMargins(dp(8), 0, dp(8), 0);
        sep.setLayoutParams(sepLp);
        sep.setBackgroundColor(Color.parseColor("#33FFFFFF"));
        bubbleView.addView(sep);

        bubbleCodeText = new TextView(this);
        bubbleCodeText.setText(shortCode(pinnedCode));
        bubbleCodeText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        bubbleCodeText.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        bubbleCodeText.setTextColor(Color.parseColor("#F5A623"));
        bubbleView.addView(bubbleCodeText);

        // ---- EXPANDED PANEL ----
        panelView = new LinearLayout(this);
        panelView.setOrientation(LinearLayout.VERTICAL);
        panelView.setPadding(dp(12), dp(10), dp(12), dp(10));
        panelView.setBackground(roundedBg("#F20D121A", "#F5A623", 1, 14));
        LinearLayout.LayoutParams panelLp = new LinearLayout.LayoutParams(dp(230), LinearLayout.LayoutParams.WRAP_CONTENT);
        panelView.setLayoutParams(panelLp);

        // Header row
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        TextView brand = new TextView(this);
        brand.setText("MLBB PING HUD");
        brand.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        brand.setTypeface(Typeface.DEFAULT_BOLD);
        brand.setTextColor(Color.parseColor("#F5A623"));
        LinearLayout.LayoutParams brandLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        brand.setLayoutParams(brandLp);
        header.addView(brand);

        TextView minBtn = makeActionChip("Min", "#171E2B", "#E2E8F0");
        minBtn.setOnClickListener(v -> setMinimized(true));
        header.addView(minBtn);

        TextView closeBtn = makeActionChip("×", "#171E2B", "#F87171");
        LinearLayout.LayoutParams closeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        closeLp.setMarginStart(dp(6));
        closeBtn.setLayoutParams(closeLp);
        closeBtn.setOnClickListener(v -> stopSelf());
        header.addView(closeBtn);

        panelView.addView(header);

        // Pinned highlight
        LinearLayout hero = new LinearLayout(this);
        hero.setOrientation(LinearLayout.HORIZONTAL);
        hero.setGravity(Gravity.CENTER_VERTICAL);
        hero.setPadding(dp(10), dp(8), dp(10), dp(8));
        hero.setBackground(roundedBg("#141B26", "#22FFFFFF", 1, 10));
        LinearLayout.LayoutParams heroLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        heroLp.setMargins(0, dp(8), 0, dp(8));
        hero.setLayoutParams(heroLp);

        panelTitleText = new TextView(this);
        panelTitleText.setText(pinnedName + "\n" + pinnedCode);
        panelTitleText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        panelTitleText.setTextColor(Color.parseColor("#F1F5F9"));
        panelTitleText.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        panelTitleText.setLayoutParams(titleLp);
        hero.addView(panelTitleText);

        panelMainPingText = new TextView(this);
        panelMainPingText.setText("-- ms");
        panelMainPingText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        panelMainPingText.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        panelMainPingText.setTextColor(Color.parseColor("#FBBF24"));
        hero.addView(panelMainPingText);

        panelView.addView(hero);

        // Top 4 server rows
        rowCodeViews = new TextView[topTargets.length];
        rowPingViews = new TextView[topTargets.length];

        for (int i = 0; i < topTargets.length; i++) {
            final ServerTarget target = topTargets[i];
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(dp(6), dp(5), dp(6), dp(5));
            row.setBackground(roundedBg("#0F151F", null, 0, 6));
            LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            );
            rowLp.setMargins(0, 0, 0, dp(4));
            row.setLayoutParams(rowLp);

            TextView nameV = new TextView(this);
            nameV.setText(target.code + " · " + target.label);
            nameV.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            nameV.setTextColor(Color.parseColor("#CBD5E1"));
            nameV.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            row.addView(nameV);
            rowCodeViews[i] = nameV;

            TextView pingV = new TextView(this);
            pingV.setText("--");
            pingV.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            pingV.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            pingV.setTextColor(Color.parseColor("#94A3B8"));
            row.addView(pingV);
            rowPingViews[i] = pingV;

            row.setOnClickListener(v -> {
                pinnedCode = target.code;
                pinnedName = target.label;
                pinnedHost = target.host;
                updateHeaderText();
                triggerSingleProbeNow();
            });
            panelView.addView(row);
        }

        // Bottom actions
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        actLp.setMargins(0, dp(6), 0, 0);
        actions.setLayoutParams(actLp);

        TextView testBtn = makeActionChip("Tes Ulang", "#F5A623", "#0A0D12");
        LinearLayout.LayoutParams tLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tLp.setMarginEnd(dp(6));
        testBtn.setLayoutParams(tLp);
        testBtn.setGravity(Gravity.CENTER);
        testBtn.setOnClickListener(v -> triggerSingleProbeNow());
        actions.addView(testBtn);

        TextView openBtn = makeActionChip("Buka App", "#171E2B", "#F1F5F9");
        openBtn.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        openBtn.setGravity(Gravity.CENTER);
        openBtn.setOnClickListener(v -> {
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(openIntent);
        });
        actions.addView(openBtn);

        panelView.addView(actions);

        rootContainer.addView(bubbleView);
        rootContainer.addView(panelView);
        setMinimized(isMinimized);

        attachDragListener(bubbleView, true);
        attachDragListener(header, false);
    }

    private TextView makeActionChip(String label, String bgHex, String textHex) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setTextColor(Color.parseColor(textHex));
        tv.setPadding(dp(10), dp(5), dp(10), dp(5));
        tv.setBackground(roundedBg(bgHex, "#22FFFFFF", 1, 8));
        return tv;
    }

    private void attachDragListener(View handle, final boolean tapToExpand) {
        handle.setOnTouchListener(new View.OnTouchListener() {
            private int initialX;
            private int initialY;
            private float initialTouchX;
            private float initialTouchY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                if (params == null || windowManager == null) return false;
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initialX = params.x;
                        initialY = params.y;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - initialTouchX;
                        float dy = event.getRawY() - initialTouchY;
                        if (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6)) {
                            moved = true;
                        }
                        params.x = initialX + (int) dx;
                        params.y = initialY + (int) dy;
                        try {
                            windowManager.updateViewLayout(rootContainer, params);
                        } catch (Exception ignored) {}
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved && tapToExpand) {
                            setMinimized(false);
                        }
                        return true;
                }
                return false;
            }
        });
    }

    private void setMinimized(boolean min) {
        this.isMinimized = min;
        if (bubbleView != null && panelView != null) {
            bubbleView.setVisibility(min ? View.VISIBLE : View.GONE);
            panelView.setVisibility(min ? View.GONE : View.VISIBLE);
        }
    }

    private String shortCode(String code) {
        if (code == null) return "ID";
        int dash = code.indexOf('-');
        return dash > 0 ? code.substring(0, dash) : code;
    }

    private void updateHeaderText() {
        uiHandler.post(() -> {
            if (bubbleCodeText != null) bubbleCodeText.setText(shortCode(pinnedCode));
            if (panelTitleText != null) panelTitleText.setText(pinnedName + "\n" + pinnedCode);
        });
    }

    private void attachOverlay() {
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        params = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.START;
        params.x = dp(18);
        params.y = dp(180);

        try {
            windowManager.addView(rootContainer, params);
        } catch (Exception e) {
            stopSelf();
        }
    }

    private void startPingLoop() {
        scheduler = Executors.newSingleThreadScheduledExecutor();
        scheduler.scheduleWithFixedDelay(this::runProbeCycle, 0, 4, TimeUnit.SECONDS);
    }

    private void triggerSingleProbeNow() {
        if (scheduler != null && !scheduler.isShutdown()) {
            scheduler.execute(this::runProbeCycle);
        }
    }

    private void runProbeCycle() {
        final int mainMs = measureTcpPing(pinnedHost);
        final int[] listMs = new int[topTargets.length];
        for (int i = 0; i < topTargets.length; i++) {
            if (isMinimized) {
                listMs[i] = -2;
            } else {
                listMs[i] = measureTcpPing(topTargets[i].host);
            }
        }

        uiHandler.post(() -> {
            String mainStr = mainMs >= 0 ? (mainMs + " ms") : "RTO";
            int mainCol = pingColor(mainMs);
            if (bubblePingText != null) {
                bubblePingText.setText(mainStr);
                bubblePingText.setTextColor(mainCol);
            }
            if (panelMainPingText != null) {
                panelMainPingText.setText(mainStr);
                panelMainPingText.setTextColor(mainCol);
            }
            if (!isMinimized && rowPingViews != null) {
                for (int i = 0; i < listMs.length; i++) {
                    if (listMs[i] == -2) continue;
                    String s = listMs[i] >= 0 ? (listMs[i] + " ms") : "RTO";
                    rowPingViews[i].setText(s);
                    rowPingViews[i].setTextColor(pingColor(listMs[i]));
                }
            }
        });
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        isRunning = false;
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        if (windowManager != null && rootContainer != null) {
            try {
                windowManager.removeView(rootContainer);
            } catch (Exception ignored) {}
        }
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
