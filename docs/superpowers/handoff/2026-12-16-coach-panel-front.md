# 프론트에 넘김: 코치 칸과 설정 "코치 모델" 줄

- 날짜: 2026-12-16 (PR #35로 main에 합쳐짐)
- 보내는 쪽: LLM 코치 앱 연결 (브랜치 feat/llm-coach-v3)
- 설계: `docs/superpowers/specs/2026-12-16-llm-coach-app-connect-design.md`
- 계획: `docs/superpowers/plans/2026-12-16-llm-coach-app-connect.md` (작업 6)

## 새로 생기는 화면 요소

### 1. 코치 칸 (운동 끝 화면 `Summary`, 기록 화면 `SessionDetail`)

- **자리:** 요약 3칸(`SessionStats`) 아래, 자세 분석 칸(`FormFindings`) 위
- **구조:** `<section aria-label="코치">`, 제목 "코치", 운동 블록마다 [운동 이름 줄 + 본문 단락]
  - 블록이 하나면 운동 이름 줄은 없음
- **상태**
  - **기다림:** 본문 자리에 "기록을 살펴보는 중입니다"(`role="status"`)
    - 자세 분석이 끝날 때까지와 모델이 답을 만드는 동안(운동 하나에 약 10초, 처음에는 모델 불러오기 몇 초가 더해짐)
  - **다 만듦:** 본문 120~600자 한국어 다나까체. 화면에서 문장마다 줄을 나눔(아래 클래스 참고). 목록·제목 없음
    - 모델 답인지 정해진 문장(템플릿)인지 화면에서 구분하지 않음
  - 블록마다 따로 바뀜(첫 운동은 다 나왔는데 둘째는 기다리는 중일 수 있음)
  - 이미 다 만든 말도 다시 기다림으로 돌아갈 수 있음: 늦게 끝난 자세 분석이 저장되거나 앱 업데이트로 코치 규칙이 바뀌면, 기록 화면을 열 때 옛 말을 지우고 다시 만듦(십수 초)
- **지금 스타일:** `FormFindings`의 `form-findings`, `form-title` 클래스를 그대로 빌려 씀. 디자인 개편 때 맞춰 바꿔도 됨
- **바꾸면 안 되는 것:** 글자 그대로 보여야 함(자르기·요약 금지). 문구 "코치", "기록을 살펴보는 중입니다"

### 2. 설정 화면 "코치 모델" 줄

- 값: "준비됨" 또는 "없음 — 정해진 문장으로 말합니다"
- 누를 수 있는 줄이 아님(표시만)

## 대략의 모습

```
루틴 완료
상체 A
[요약 3칸]
코치
  덤벨 벤치프레스
  30kg으로 3세트 10·10·9회 하셨습니다. … 다음 운동은 …
  랫풀다운
  기록을 살펴보는 중입니다
자세 분석 …
세트 기록 …
[홈으로]
```

## 실제 파일과 클래스 이름 (작업 6 완료)

- 컴포넌트: `apps/app/src/screens/CoachNotes.tsx` (`CoachNotes({ store, queue, session })`)
  - 쓰는 곳: `Summary.tsx`(운동 끝), `SessionDetail.tsx`(기록 상세). `coachQueue` prop이 없으면 그리지 않음
  - 설정 줄: `apps/app/src/screens/Settings.tsx`의 "코치 모델" 줄(`coachModelExists` prop이 없으면 줄 없음)
- 클래스
  - 칸: `<section class="form-findings coach-notes" aria-label="코치">`, 제목 `<h2 class="form-title">코치</h2>`
  - 블록: `div.coach-note` 안에 이름 `p.label.coach-note-name`(블록이 둘 이상일 때만), 본문 `div.coach-note-text` 안에 문장마다 `p.coach-note-sentence`(`splitSentences`가 "다."·"오." 뒤 공백과 줄바꿈에서 나눔, 저장된 text는 그대로). 문장 사이 간격은 `form.css`의 `.coach-note-sentence + .coach-note-sentence` 한 규칙
  - 기다림: `p.coach-note-text[role="status"]` "기록을 살펴보는 중입니다"
  - `coach-*` 클래스에는 아직 전용 스타일이 없음(`form-findings`·`form-title`·`label` 스타일을 빌려 씀). 디자인 개편 때 `apps/app/src/styles/form.css` 근처에 더하면 됨
- 설정 줄: `div.list-item.settings-row` 안에 `span.settings-name` "코치 모델"과 `span.label` 값. 위에 `p.label.settings-group` "코치"
- 보이지 않는 경우: 말이 빈 문자열인 블록은 그리지 않고, 모든 블록이 비면 칸 전체를 그리지 않음

## 스크린샷

- 다 만든 상태(운동 끝 화면): `coach-panel-done.png` — 줄바꿈 넣기 전
- 문장별 줄바꿈 뒤(기록 상세 화면): `coach-panel-lines.png`
- 기다림 상태는 몇 초뿐이라 찍지 못함. 문구는 "기록을 살펴보는 중입니다"
