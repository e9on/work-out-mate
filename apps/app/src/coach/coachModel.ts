/** 코치 모델 파일 이름. 형식을 바꾸면(현재 Q4_K_M, S23에서 Q8_0은 메모리 부족으로 앱이 꺼짐) 이 한 줄만 바꾼다 */
export const COACH_MODEL_FILE = 'lora_v3e-Q4_K_M.gguf';

/** 코치 모델 경로(LlmProbe와 같은 폴더). PC에서 adb로 복사해 둔다 */
export const COACH_MODEL_PATH = `/sdcard/Android/data/com.workoutmate.app/files/models/${COACH_MODEL_FILE}`;

/** 생성 설정: 평가와 같다 */
export const COACH_GEN_OPTS = { temperature: 0.3, maxTokens: 500, stop: ['<|eot_id|>'] };

/** 블록 하나의 생성 시간 한도(ms). 넘기면 템플릿을 저장한다 */
export const COACH_TIMEOUT_MS = 60_000;

/**
 * 코치 모델 불러오기 시간 한도(ms). S23 실측은 약 4초.
 * 넘기면 그 블록을 저장하지 않고 대기열에 남겨 나중에 다시 시도하며, 분석 잠금은 푼다.
 */
export const COACH_LOAD_TIMEOUT_MS = 30_000;

/** 불러오기 시간 초과 뒤 첫 재시도 간격(ms). 실패할 때마다 두 배, 최대 COACH_LOAD_RETRY_MAX_MS */
export const COACH_LOAD_RETRY_MS = 60_000;
export const COACH_LOAD_RETRY_MAX_MS = 10 * 60_000;

/**
 * 같은 앱 실행 안에서 첫 불러오기가 시간 한도를 넘긴 뒤 다시 시도하는 횟수(1분·2분·4분 뒤).
 * 첫 시도까지 load는 모두 1 + COACH_LOAD_RETRIES번. 재시도까지 다 넘기면 남은 블록을 loadTimeout 템플릿으로 저장한다
 */
export const COACH_LOAD_RETRIES = 3;

/**
 * 분석이 쉬는데도 분석이 없는(null) 영상이 남은 세션을 기다리는 한도(ms). 실측은 영상 하나에 70~85초.
 * 넘기면 그 영상 없이 말을 만들고, 나중에 분석이 저장되면 말을 다시 만든다.
 */
export const COACH_ANALYSIS_WAIT_MS = 3 * 60_000;
