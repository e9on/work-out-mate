# 운동 자세 탭·코치 탭 자리 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 아래 탭을 `홈 · 자세 · 코치 · 기록 · 설정`으로 바꾸고, 자세 탭에서 운동을 골라 카메라 내용 없는 자세 안내를 보며, 코치 탭은 대화 화면 틀만 둔다.

**Architecture:** 라우터 없이 `Screen` 상태에 `form`·`formDetail`·`coach`를 더한다. 자세 안내 본문은 FormGuide에서 `FormGuideBody`로 떼어 창(기존)과 탭 화면(새)이 함께 쓴다. 부위 거르기·목록은 ExercisePicker에서 `ExerciseBrowser`로 떼어 함께 쓴다.

**Tech Stack:** React 18, Vitest + Testing Library, CSS 파일(styles/).

**Spec:** `docs/superpowers/specs/2026-12-30-form-tab-coach-chat-design.md`

## Global Constraints

- 화면 문장은 "합니다"체, "다."로 끝. "~하십시오" 금지. 논문 저자·연도 없음.
- 자세 탭 화면에는 촬영 칸과 "카메라 판정" 표시가 없다. 운동 직전 창(FormGuide)은 그대로.
- 새 의존성 없음. `apps/app/package.json` 버전 1.9.0 → 1.10.0(+ package-lock의 apps/app 항목).
- 작업 폴더에서는 `@wom/core`를 작업 폴더 core로 alias한 임시 vitest 설정으로 시험한다.

## Review Focus

- 도구를 바꿨을 때 그 도구에 없는 방식이 남아 있으면 기본 방식으로 돌아간다(resolveVariant).
- 자세 상세에서 폰 뒤로 가기 → 자세 목록, 목록에서 → 홈.
- 도구·방식이 하나뿐인 운동은 버튼 줄을 숨긴다.
- 코치 탭 입력칸은 꺼져 있고 보내기 동작이 없다.
- 탭 다섯 칸이 좁은 폰(360px)에서 한 줄에 들어간다.

---

### Task 1: 자세 본문 떼기와 카메라 끄기

**Files:** Modify `src/screens/FormGuide.tsx`; Test `test/FormGuide.test.tsx`

- `FormGuideBody({ exercise, equipment?, variant?, showCamera, controls? }: …)`: 제목(h2), `controls`(제목 아래 슬롯), 사진, 근육, (showCamera일 때만) 촬영 칸, 묶음. showCamera가 false면 "카메라 판정" 표시도 없다.
- `FormGuide`는 창 껍데기 + `FormGuideBody showCamera`. 기존 시험 그대로 통과.
- 새 시험: `FormGuideBody showCamera={false}`이면 h3가 `['쓰는 근육','준비 자세','움직임 요령','흔한 실수']`, 본문에 "카메라" 없음.

### Task 2: 운동 목록 떼기

**Files:** Create `src/screens/ExerciseBrowser.tsx`; Modify `src/screens/ExercisePicker.tsx`

- `ExerciseBrowser({ value?, onPick })`: 부위 버튼 + 목록(지금 ExercisePicker의 pick-tabs·pick-list 그대로). ExercisePicker는 Sheet 안에 이것을 쓴다. 기존 RoutineEdit 시험이 그대로 통과해야 한다.

### Task 3: 자세 탭 화면

**Files:** Create `src/screens/FormTab.tsx`(목록 `FormTab`, 상세 `FormDetail`); Test `test/FormTab.test.tsx`; CSS `src/styles/guide.css`

- `FormTab({ onOpen(id) })`: `<main className="screen form-tab">` 제목 h1 "운동 자세" + ExerciseBrowser.
- `FormDetail({ exercise, onBack })`: "‹ 운동 자세" 버튼, 도구 칩(둘 이상일 때, 이름 바벨·덤벨·맨몸·케이블), 방식 칩(둘 이상일 때, 이름은 `exerciseLabel(ex, eq, v)`), 본문 `FormGuideBody showCamera={false}`.
- 시험: 스쿼트 상세에서 "덤벨" 누르면 h2가 "고블릿 스쿼트"; 풀업에서 "친업" 칩; 플랭크는 도구 칩 없음; 본문에 "카메라" 없음; "운동 자세" 버튼 누르면 onBack.

### Task 4: 코치 탭 자리

**Files:** Create `src/screens/Coach.tsx`; CSS `src/styles/coach.css`(main.tsx에 import); Test `test/Coach.test.tsx`

- h1 "코치", 코치 말풍선 둘: "안녕하세요. 오늘 컨디션을 알려 주시면 몸에 맞는 루틴을 만들어 드립니다." / "컨디션으로 루틴 받기는 준비 중입니다." 입력칸 `disabled`, placeholder "준비 중입니다".

### Task 5: 탭·화면 잇기

**Files:** Modify `src/screens/TabBar.tsx`, `src/app/screens.ts`, `src/App.tsx`; Test `test/App.test.tsx`

- Tab: `'home'|'form'|'coach'|'history'|'settings'`, 라벨 홈·자세·코치·기록·설정.
- Screen: `{kind:'form'}`, `{kind:'formDetail'; exercise: ExerciseId}`, `{kind:'coach'}`. SCREEN_TABS: form·formDetail→'form', coach→'coach'. BACK: form·coach→home, formDetail→form.
- App 시험: 탭 "자세" → 목록 → 스쿼트 → 자세 화면 → 뒤로 → 목록; 탭 "코치" → "준비 중입니다".
- 버전 1.10.0, core·app 시험·형 검사·빌드, 화면 확인, 커밋.
