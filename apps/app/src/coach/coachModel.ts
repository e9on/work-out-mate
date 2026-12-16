/** 코치 모델 파일 이름. 형식을 바꾸면(예: Q4_K_M) 이 한 줄만 바꾼다 */
export const COACH_MODEL_FILE = 'lora_v3e-Q8_0.gguf';

/** 코치 모델 경로(LlmProbe와 같은 폴더). PC에서 adb로 복사해 둔다 */
export const COACH_MODEL_PATH = `/sdcard/Android/data/com.workoutmate.app/files/models/${COACH_MODEL_FILE}`;

/** 생성 설정: 평가와 같다 */
export const COACH_GEN_OPTS = { temperature: 0.3, maxTokens: 500, stop: ['<|eot_id|>'] };

/** 블록 하나의 생성 시간 한도(ms). 넘기면 템플릿을 저장한다 */
export const COACH_TIMEOUT_MS = 60_000;
