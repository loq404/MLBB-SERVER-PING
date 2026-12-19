package com.mlbb.serverping;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FloatingPingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
