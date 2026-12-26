// LLM 코치 JNI 래퍼(LlmPlugin.java의 native 메서드).
// llama.cpp include/llama.h API로 모델 불러오기, chat template 적용, 온도 샘플링, stop 문자열 중단, 시간 측정을 한다.
// 모델은 한 번에 하나만 든다. 모든 호출은 g_mutex로 직렬화한다.
#include <jni.h>
#include <android/log.h>

#include <chrono>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>

#include "ggml-backend.h"
#include "llama.h"

#define LOG_TAG "WomLlm"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

namespace {

std::mutex g_mutex;
bool g_backend_ready = false;
llama_model *g_model = nullptr;
llama_context *g_ctx = nullptr;
bool g_npu = false;

using Clock = std::chrono::steady_clock;

double ms_since(Clock::time_point t0) {
    return std::chrono::duration<double, std::milli>(Clock::now() - t0).count();
}

// llama.cpp·ggml 로그를 logcat(WomLlm)으로 보낸다. 관문 실패 원인(HTP0, libcdsprpc) 확인용.
void log_cb(ggml_log_level level, const char *text, void *) {
    int prio = ANDROID_LOG_INFO;
    if (level == GGML_LOG_LEVEL_ERROR) prio = ANDROID_LOG_ERROR;
    else if (level == GGML_LOG_LEVEL_WARN) prio = ANDROID_LOG_WARN;
    else if (level == GGML_LOG_LEVEL_DEBUG) prio = ANDROID_LOG_DEBUG;
    __android_log_write(prio, LOG_TAG, text);
}

void throw_java(JNIEnv *env, const std::string &msg) {
    LOGE("%s", msg.c_str());
    jclass cls = env->FindClass("java/lang/IllegalStateException");
    if (cls) env->ThrowNew(cls, msg.c_str());
}

std::string to_std(JNIEnv *env, jstring s) {
    if (!s) return {};
    // GetStringUTFChars는 modified UTF-8이라 4바이트 문자가 깨질 수 있다. String.getBytes("UTF-8")로 받는다.
    jclass strCls = env->GetObjectClass(s);
    jmethodID getBytes = env->GetMethodID(strCls, "getBytes", "(Ljava/lang/String;)[B");
    jstring charset = env->NewStringUTF("UTF-8");
    auto bytes = (jbyteArray) env->CallObjectMethod(s, getBytes, charset);
    env->DeleteLocalRef(charset);
    env->DeleteLocalRef(strCls);
    if (env->ExceptionCheck() || !bytes) return {};
    jsize n = env->GetArrayLength(bytes);
    std::string out((size_t) n, '\0');
    env->GetByteArrayRegion(bytes, 0, n, reinterpret_cast<jbyte *>(out.data()));
    env->DeleteLocalRef(bytes);
    return out;
}


std::string device_list() {
    std::string out;
    for (size_t i = 0; i < ggml_backend_dev_count(); ++i) {
        ggml_backend_dev_t d = ggml_backend_dev_get(i);
        if (!out.empty()) out += ", ";
        out += ggml_backend_dev_name(d);
        out += "(";
        out += ggml_backend_dev_description(d);
        out += ")";
    }
    return out.empty() ? "없음" : out;
}

void free_model() {
    if (g_ctx) llama_free(g_ctx);
    if (g_model) llama_model_free(g_model);
    g_ctx = nullptr;
    g_model = nullptr;
}

std::string token_piece(const llama_vocab *vocab, llama_token tok) {
    char buf[256];
    int n = llama_token_to_piece(vocab, tok, buf, sizeof(buf), 0, true);
    if (n < 0) {
        std::string big((size_t) -n, '\0');
        n = llama_token_to_piece(vocab, tok, big.data(), (int32_t) big.size(), 0, true);
        return n > 0 ? big.substr(0, (size_t) n) : std::string();
    }
    return std::string(buf, (size_t) n);
}

// 백엔드 준비. libDir(앱 nativeLibraryDir)에서 ggml 백엔드 .so를 불러온 뒤 장치 목록을 logcat에 남긴다.
// 참고: 이 배포본(b12950)은 GGML_BACKEND_DL=OFF라 CPU·OpenCL·Hexagon이 libggml.so에 링크로 등록된다.
// 그래서 ggml_backend_load_all_from_path는 새 장치를 더하지 않을 수 있고, 각 .so에 ggml_backend_init이 없다는 로그가 남을 수 있다(무해).
// 동적 불러오기 빌드로 바꿔도 같은 코드로 동작하도록 부른다.
void init_backend(const std::string &libDir) {
    if (g_backend_ready) return;
    llama_log_set(log_cb, nullptr);
    LOGI("백엔드 불러오기 전 장치: %s", device_list().c_str());
    ggml_backend_load_all_from_path(libDir.c_str());
    llama_backend_init();
    g_backend_ready = true;
    LOGI("백엔드 불러온 뒤 장치: %s", device_list().c_str());
}

}  // namespace

extern "C" {

JNIEXPORT void JNICALL
Java_io_github_e9on_sologym_llm_LlmPlugin_nativeInit(JNIEnv *env, jclass, jstring jlibDir) {
    std::lock_guard<std::mutex> lock(g_mutex);
    init_backend(to_std(env, jlibDir));
}

JNIEXPORT jstring JNICALL
Java_io_github_e9on_sologym_llm_LlmPlugin_nativeDevices(JNIEnv *env, jclass) {
    std::lock_guard<std::mutex> lock(g_mutex);
    return env->NewStringUTF(device_list().c_str());
}

// device: npu이면 HTP0 장치에 모든 층을 올린다(-dev HTP0 -ngl 99와 같다). cpu이면 장치 없이 CPU만 쓴다.
JNIEXPORT void JNICALL
Java_io_github_e9on_sologym_llm_LlmPlugin_nativeLoad(JNIEnv *env, jclass, jstring jpath, jboolean npu, jint nCtx) {
    std::lock_guard<std::mutex> lock(g_mutex);
    if (!g_backend_ready) {
        throw_java(env, "백엔드가 준비되지 않았습니다(nativeInit 먼저)");
        return;
    }
    free_model();

    std::string path = to_std(env, jpath);
    LOGI("장치 목록: %s", device_list().c_str());

    llama_model_params mp = llama_model_default_params();
    ggml_backend_dev_t devs[2] = {nullptr, nullptr};
    if (npu) {
        devs[0] = ggml_backend_dev_by_name("HTP0");
        if (!devs[0]) {
            throw_java(env, "HTP0 장치가 없습니다. 보이는 장치: " + device_list());
            return;
        }
        mp.n_gpu_layers = 99;
    } else {
        mp.n_gpu_layers = 0;
    }
    mp.devices = devs;  // npu: {HTP0, NULL}, cpu: {NULL}(빈 목록 = CPU만)

    auto t0 = Clock::now();
    g_model = llama_model_load_from_file(path.c_str(), mp);
    if (!g_model) {
        throw_java(env, "모델을 불러오지 못했습니다: " + path);
        return;
    }

    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = nCtx > 0 ? (uint32_t) nCtx : 2048;
    cp.n_batch = cp.n_ctx;
    // 계산 공간은 한 번에 계산하는 토큰 수(n_ubatch) × 어휘 수(128259) × 4바이트만큼 잡힌다.
    // 기본 512면 HTP0에 약 261MB라 메모리가 모자라 앱이 꺼질 수 있어 128로 줄인다(약 65MB, 질문 읽기만 조금 느려진다)
    cp.n_ubatch = 128;
    cp.no_perf = false;
    // 대화 기억(KV)을 8비트로 둔다: f16 256MB → 약 136MB. V를 양자화하려면 flash attention이 켜져야 한다.
    // 장치가 받지 않으면 f16으로 다시 만든다
    cp.type_k = GGML_TYPE_Q8_0;
    cp.type_v = GGML_TYPE_Q8_0;
    cp.flash_attn_type = LLAMA_FLASH_ATTN_TYPE_ENABLED;
    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) {
        LOGI("8비트 대화 기억을 만들지 못해 f16으로 다시 만든다");
        cp.type_k = GGML_TYPE_F16;
        cp.type_v = GGML_TYPE_F16;
        cp.flash_attn_type = LLAMA_FLASH_ATTN_TYPE_AUTO;
        g_ctx = llama_init_from_model(g_model, cp);
    }
    if (!g_ctx) {
        free_model();
        throw_java(env, "컨텍스트를 만들지 못했습니다");
        return;
    }
    g_npu = npu;
    LOGI("모델 불러오기 %.0f ms (장치 %s, n_ctx %u)", ms_since(t0), npu ? "HTP0" : "CPU", cp.n_ctx);
}

// 반환: 답 본문(UTF-8 바이트). timingsOut[0..3] = promptTokens, promptMs, genTokens, genMs
JNIEXPORT jbyteArray JNICALL
Java_io_github_e9on_sologym_llm_LlmPlugin_nativeGenerate(JNIEnv *env, jclass, jstring jsystem, jstring juser, jint maxTokens,
                                                    jfloat temperature, jobjectArray jstop, jdoubleArray timingsOut) {
    std::lock_guard<std::mutex> lock(g_mutex);
    if (!g_model || !g_ctx) {
        throw_java(env, "모델이 불러와지지 않았습니다");
        return nullptr;
    }
    const llama_vocab *vocab = llama_model_get_vocab(g_model);

    // jsystem이 null이면 raw 경로: user가 이미 조립된 대화 문자열이므로 템플릿을 적용하지 않는다.
    const bool raw = (jsystem == nullptr);
    std::string system = raw ? std::string() : to_std(env, jsystem);
    std::string user = to_std(env, juser);
    std::vector<std::string> stops;
    if (jstop) {
        jsize n = env->GetArrayLength(jstop);
        for (jsize i = 0; i < n; ++i) {
            auto s = (jstring) env->GetObjectArrayElement(jstop, i);
            std::string v = to_std(env, s);
            if (!v.empty()) stops.push_back(v);
            env->DeleteLocalRef(s);
        }
    }

    // 1) chat template 적용(raw면 건너뛰고 조립된 문자열을 그대로 쓴다)
    std::string prompt;
    if (raw) {
        prompt = user;
    } else {
        const char *tmpl = llama_model_chat_template(g_model, nullptr);
        llama_chat_message msgs[2] = {{"system", system.c_str()}, {"user", user.c_str()}};
        std::vector<char> buf(2 * (system.size() + user.size()) + 1024);
        int32_t n = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), (int32_t) buf.size());
        if (n > (int32_t) buf.size()) {
            buf.resize((size_t) n + 1);
            n = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), (int32_t) buf.size());
        }
        if (n < 0) {
            throw_java(env, "chat template을 적용하지 못했습니다");
            return nullptr;
        }
        prompt.assign(buf.data(), (size_t) n);
    }

    // 2) 토큰화. 템플릿이 BOS를 이미 넣었으면 다시 넣지 않는다.
    bool add_bos = llama_vocab_get_add_bos(vocab);
    if (add_bos) {
        std::string bos = token_piece(vocab, llama_vocab_bos(vocab));
        if (!bos.empty() && prompt.compare(0, bos.size(), bos) == 0) add_bos = false;
    }
    int32_t nt = -llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), nullptr, 0, add_bos, true);
    std::vector<llama_token> tokens((size_t) (nt > 0 ? nt : 0));
    if (nt <= 0 || llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), tokens.data(), nt, add_bos, true) < 0) {
        throw_java(env, "토큰화에 실패했습니다");
        return nullptr;
    }
    const int n_ctx = (int) llama_n_ctx(g_ctx);
    if ((int) tokens.size() + maxTokens > n_ctx) {
        throw_java(env, "질문이 너무 깁니다: " + std::to_string(tokens.size()) + "토큰(+최대 " +
                            std::to_string(maxTokens) + ") > n_ctx " + std::to_string(n_ctx));
        return nullptr;
    }

    llama_memory_clear(llama_get_memory(g_ctx), true);

    // 3) 샘플러: top_k → top_p → 온도 → 무작위 추출(탐욕적이 아님)
    llama_sampler *smpl = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(smpl, llama_sampler_init_top_k(40));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_p(0.95f, 1));
    llama_sampler_chain_add(smpl, llama_sampler_init_temp(temperature));
    llama_sampler_chain_add(smpl, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    // 4) 질문 읽기
    auto tp = Clock::now();
    if (llama_decode(g_ctx, llama_batch_get_one(tokens.data(), (int32_t) tokens.size())) != 0) {
        llama_sampler_free(smpl);
        throw_java(env, "질문 읽기(decode)에 실패했습니다");
        return nullptr;
    }
    double promptMs = ms_since(tp);

    // 5) 답 만들기. EOG 토큰이나 stop 문자열이 나오면 멈춘다.
    std::string out;
    int genTokens = 0;
    bool failed = false;
    auto tg = Clock::now();
    for (int i = 0; i < maxTokens; ++i) {
        llama_token tok = llama_sampler_sample(smpl, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, tok)) break;
        ++genTokens;
        out += token_piece(vocab, tok);
        bool stopped = false;
        for (const auto &s : stops) {
            size_t pos = out.find(s);
            if (pos != std::string::npos) {
                out.resize(pos);
                stopped = true;
                break;
            }
        }
        if (stopped) break;
        if (llama_decode(g_ctx, llama_batch_get_one(&tok, 1)) != 0) {
            failed = true;
            break;
        }
    }
    double genMs = ms_since(tg);
    llama_sampler_free(smpl);
    if (failed) {
        throw_java(env, "답 만들기(decode)에 실패했습니다");
        return nullptr;
    }

    LOGI("질문 %zu토큰 %.0f ms, 답 %d토큰 %.0f ms (%s)", tokens.size(), promptMs, genTokens, genMs, g_npu ? "HTP0" : "CPU");
    if (timingsOut && env->GetArrayLength(timingsOut) >= 4) {
        jdouble t[4] = {(double) tokens.size(), promptMs, (double) genTokens, genMs};
        env->SetDoubleArrayRegion(timingsOut, 0, 4, t);
    }
    jbyteArray result = env->NewByteArray((jsize) out.size());
    env->SetByteArrayRegion(result, 0, (jsize) out.size(), reinterpret_cast<const jbyte *>(out.data()));
    return result;
}

JNIEXPORT void JNICALL
Java_io_github_e9on_sologym_llm_LlmPlugin_nativeUnload(JNIEnv *, jclass) {
    std::lock_guard<std::mutex> lock(g_mutex);
    free_model();
}

}  // extern "C"
