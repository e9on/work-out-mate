package com.workoutmate.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.workoutmate.app.llm.LlmPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 앱 안에 둔 플러그인은 super.onCreate 전에 등록한다
        registerPlugin(LlmPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
