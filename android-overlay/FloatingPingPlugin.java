package com.mlbb.serverping;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FloatingPing")
public class FloatingPingPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context ctx = getContext();
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
        JSObject ret = new JSObject();
        ret.put("available", true);
        ret.put("hasPermission", granted);
        ret.put("running", FloatingPingService.isRunning);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ctx)) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("hasPermission", false);
            ret.put("openedSettings", true);
            call.resolve(ret);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("hasPermission", true);
        ret.put("openedSettings", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void startOverlay(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ctx)) {
            Intent permIntent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
            );
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(permIntent);
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }

        String serverCode = call.getString("serverCode", "ID-JKT");
        String serverName = call.getString("serverName", "Indonesia");
        String serverHost = call.getString("serverHost", "dynamodb.ap-southeast-3.amazonaws.com");
        boolean startMinimized = call.getBoolean("minimized", true);

        Intent svcIntent = new Intent(ctx, FloatingPingService.class);
        svcIntent.putExtra(FloatingPingService.EXTRA_CODE, serverCode);
        svcIntent.putExtra(FloatingPingService.EXTRA_NAME, serverName);
        svcIntent.putExtra(FloatingPingService.EXTRA_HOST, serverHost);
        svcIntent.putExtra(FloatingPingService.EXTRA_MINIMIZED, startMinimized);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ContextCompat.startForegroundService(ctx, svcIntent);
        } else {
            ctx.startService(svcIntent);
        }

        JSObject ret = new JSObject();
        ret.put("started", true);
        ret.put("needsPermission", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopOverlay(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, FloatingPingService.class));
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }
}
