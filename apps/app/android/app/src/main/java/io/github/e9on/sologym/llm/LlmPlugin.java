package io.github.e9on.sologym.llm;

import android.system.ErrnoException;
import android.system.Os;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * LLM 코치용 Capacitor 플러그인 'Llm'. llama.cpp(libllm_jni.so)를 JNI로 부른다.
 * 메서드: load(modelPath, device) · generate(system, user, opts) · unload(). 인자·반환은 src/platform/llm.ts와 같다.
 * 답 만들기는 몇 초 걸리므로 전용 스레드 하나에서 차례로 실행한다.
 */
@CapacitorPlugin(name = "Llm")
public class LlmPlugin extends Plugin {
    private static final String TAG = "WomLlm";
    private static final int N_CTX = 2048;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static boolean nativeLoaded = false;
    private String device = "cpu";

    private static native void nativeInit(String libDir);
    private static native String nativeDevices();
    private static native void nativeLoad(String path, boolean npu, int nCtx);
    private static native byte[] nativeGenerate(String system, String user, int maxTokens, float temperature, String[] stop, double[] timingsOut);
    private static native void nativeUnload();

    /**
     * 네이티브 라이브러리를 처음 쓸 때 불러오고 ggml 백엔드를 준비한다.
     * Hexagon 백엔드가 DSP 쪽 모듈(libggml-htp-v73.so)을 찾도록, 불러오기 전에 ADSP_LIBRARY_PATH를 앱 네이티브 폴더로 둔다.
     */
    private synchronized void ensureNative() throws ErrnoException {
        if (nativeLoaded) return;
        String libDir = getContext().getApplicationInfo().nativeLibraryDir;
        Os.setenv("ADSP_LIBRARY_PATH", libDir, true);
        Log.i(TAG, "ADSP_LIBRARY_PATH=" + libDir);
        System.loadLibrary("llm_jni");
        // ggml 백엔드(.so)를 앱 네이티브 폴더에서 불러온다. 불러온 장치 목록은 logcat(WomLlm)에 남는다.
        nativeInit(libDir);
        nativeLoaded = true;
        Log.i(TAG, "장치: " + nativeDevices());
    }

    @PluginMethod
    public void load(PluginCall call) {
        String modelPath = call.getString("modelPath");
        String dev = call.getString("device", "npu");
        if (modelPath == null || modelPath.isEmpty()) {
            call.reject("modelPath가 없습니다");
            return;
        }
        if (!"npu".equals(dev) && !"cpu".equals(dev)) {
            call.reject("device는 npu 또는 cpu여야 합니다: " + dev);
            return;
        }
        worker.execute(() -> {
            try {
                ensureNative();
                nativeLoad(modelPath, "npu".equals(dev), N_CTX);
                device = dev;
                call.resolve();
            } catch (Throwable e) {
                Log.e(TAG, "load 실패", e);
                call.reject(e.getMessage() != null ? e.getMessage() : e.toString());
            }
        });
    }

    @PluginMethod
    public void generate(PluginCall call) {
        runGenerate(call, call.getString("system", ""), call.getString("user", ""));
    }

    /** 이미 조립된 대화 문자열(prompt)을 템플릿 없이 그대로 넘긴다. system이 null인 nativeGenerate 호출이다. */
    @PluginMethod
    public void generateRaw(PluginCall call) {
        String prompt = call.getString("prompt");
        if (prompt == null || prompt.isEmpty()) {
            call.reject("prompt가 없습니다");
            return;
        }
        runGenerate(call, null, prompt);
    }

    @PluginMethod
    public void fileExists(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("path가 없습니다");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("exists", new File(path).isFile());
        call.resolve(ret);
    }

    private void runGenerate(PluginCall call, String system, String user) {
        JSObject opts = call.getObject("opts", new JSObject());
        int maxTokens = opts.optInt("maxTokens", 400);
        float temperature = (float) opts.optDouble("temperature", 0.3);
        String[] stop = new String[0];
        try {
            JSONArray arr = opts.optJSONArray("stop");
            if (arr != null) {
                stop = new String[arr.length()];
                for (int i = 0; i < arr.length(); i++) stop[i] = arr.getString(i);
            }
        } catch (JSONException e) {
            call.reject("stop은 문자열 배열이어야 합니다");
            return;
        }
        final String[] stops = stop;
        worker.execute(() -> {
            try {
                ensureNative();
                double[] t = new double[4];
                byte[] bytes = nativeGenerate(system, user, maxTokens, temperature, stops, t);
                JSObject timings = new JSObject();
                timings.put("promptTokens", (int) t[0]);
                timings.put("promptMs", t[1]);
                timings.put("genTokens", (int) t[2]);
                timings.put("genMs", t[3]);
                timings.put("device", device);
                JSObject ret = new JSObject();
                ret.put("text", new String(bytes, StandardCharsets.UTF_8));
                ret.put("timings", timings);
                call.resolve(ret);
            } catch (Throwable e) {
                Log.e(TAG, "generate 실패", e);
                call.reject(e.getMessage() != null ? e.getMessage() : e.toString());
            }
        });
    }

    @PluginMethod
    public void unload(PluginCall call) {
        worker.execute(() -> {
            try {
                if (nativeLoaded) nativeUnload();
                call.resolve();
            } catch (Throwable e) {
                call.reject(e.getMessage() != null ? e.getMessage() : e.toString());
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        worker.execute(() -> {
            if (nativeLoaded) nativeUnload();
        });
        worker.shutdown();
    }
}
