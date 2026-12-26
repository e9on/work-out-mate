/**
 * 코치 모델 파일 이름. 형식을 바꾸면 이 한 줄만 바꾼다(S23에서 Q8_0은 메모리 부족으로 앱이 꺼짐).
 * 2026-12-22 Q4_K_M → Q4_0: S23 NPU 실측 모델 메모리 1,416 → 1,188MB, 답 쓰기 속도 비슷(초당 20.5 → 22.3토큰),
 * 같은 100문항 자동 검사 99 → 100, 사실 왜곡 판정 2 → 0(docs/reports/코치 메모리 줄이기 조사)
 */
export const COACH_MODEL_FILE = 'lora_v4-Q4_0.gguf';

/**
 * 코치 검사·템플릿 규칙 판 번호. checkAnswer·renderTemplate(그리고 저장된 말을 가르는 다른 규칙)를 고칠 때 손으로 1 올린다.
 * 저장된 말의 열쇠(noteKey)에 COACH_MODEL_FILE과 함께 들어가, 둘 중 하나가 바뀌면 저장된 말을 다시 만든다(최종 검토 I2)
 */
export const COACH_RULES_VERSION = 2;

/** 코치 모델 경로(LlmProbe와 같은 폴더). PC에서 adb로 복사해 둔다 */
export const COACH_MODEL_PATH = `/sdcard/Android/data/io.github.e9on.sologym/files/models/${COACH_MODEL_FILE}`;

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
 * 코치 모델 내리기 시간 한도(ms). 불러오기와 같다. 생성이 멈추면 내리기도 그 뒤에 줄을 서서 끝나지 않으므로,
 * 넘기면 분석 잠금을 풀고 그 약속이 끝나기 전에는 다시 불러오지 않는다(최종 검토 I3)
 */
export const COACH_UNLOAD_TIMEOUT_MS = COACH_LOAD_TIMEOUT_MS;

/**
 * 저장된 템플릿을 다음 앱 실행에서 다시 시도하는 횟수(사유별, 앱 실행 한 번에 한 번).
 * loadTimeout은 2번(처음 실행까지 3번 실행 뒤 그만둔다), 생성 timeout·error는 1번(최종 검토 M1·M2).
 * 다른 사유(검사에 걸림·noModel·loadFailed 등)는 다시 시도하지 않는다
 */
export const COACH_NOTE_RETRIES: Readonly<Record<string, number>> = { loadTimeout: 2, timeout: 1, error: 1 };

/**
 * 분석이 쉬는데도 분석이 없는(null) 영상이 남은 세션을 기다리는 한도(ms). 실측은 영상 하나에 70~85초.
 * 넘기면 그 영상 없이 말을 만들고, 나중에 분석이 저장되면 말을 다시 만든다.
 */
export const COACH_ANALYSIS_WAIT_MS = 3 * 60_000;
