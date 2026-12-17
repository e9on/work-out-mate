# 상업 출시 점검: 만든 콘텐츠와 이름 (2026-12-17, main 0d849ce 기준)

위험도: 높음 = 출시 전에 꼭 처리, 중간 = 출시 전에 처리하는 편이 좋음, 낮음 = 기록만 해 두면 됨.

## 1. 운동 사진·근육 그림 (apps/app/public/guide/, 139장)

| 항목 | 상태 | 위험 | 해야 할 일 | 근거 위치/URL |
|---|---|---|---|---|
| 만든 도구 | 원본 PNG 148장 모두 C2PA 서명에 `ChatGPT` / `gpt-image` / `OpenAI Media Service` / `trainedAlgorithmicMedia`(AI 생성) 기록. 2026-12-16 생성. 설계 문서에는 "Stable Diffusion" 문구가 남아 있으나 실제로는 쓰지 않음 | 낮음 | 설계 문서의 도구 기록을 고침 | `D:/work-out-mate-data/guide-images/originals/*.png`(caBX 덩어리), `originals/이미지_목록과_검토사항.md` "규격 및 이용 기록" |
| 약관: 소유권·상업 사용 | OpenAI 이용약관(2026-01-01 시행) 원문: "you (a) retain your ownership rights in Input and (b) own the Output.", "We hereby assign to you all our right, title, and interest, if any, in and to Output." 상업 사용을 막는 조항 없음. EEA·스위스·영국 거주자는 별도 EU 약관 | 낮음 | 생성한 계정이 개인 약관(ROW)인지 확인하고, 약관 날짜를 기록 | https://openai.com/policies/row-terms-of-use/ |
| 약관: 단서 | "output may not be unique ... other users may receive similar output", 양도는 다른 사람의 출력에는 미치지 않음. "if any"라 OpenAI가 가진 권리만 넘김. AI 생성물은 나라에 따라 저작권 보호가 약하거나 없음 → 남이 비슷한 사진을 써도 막기 어려움 | 중간 | 사진을 독점 자산으로 보지 말 것(경쟁 앱이 베껴도 권리 주장이 약함) | 같은 URL |
| 약관: 금지 사항 | "Represent that Output was human-generated when it was not." 금지, 남의 권리 침해 금지. AI 표시 의무 조항은 없음 | 낮음 | 스토어 설명·앱에서 "직접 촬영한 사진"처럼 말하지 않기. 앱 정보 화면에 "운동 사진은 AI로 만들었습니다" 한 줄 권장 | 같은 URL |
| 설계 문서의 약관 기록 칸 | `## 6. 저장과 라이선스`의 기록 표가 비어 있음 | 중간 | 날짜·서비스(ChatGPT, gpt-image)·위 조항·사진 수를 채움 | `docs/specs/2026-12-16-form-guide-images.md` 6절 |
| C2PA 표시 사라짐 | 앱에 넣은 webp는 메타데이터 없음(긴 변 640px 변환에서 빠짐). 법적 의무는 확인 못 함(한국 AI 기본법·EU AI Act의 표시 의무는 주로 생성 서비스 제공자 쪽) | 낮음 | 원본 PNG를 보관해 생성 증거로 남김 | `apps/app/public/guide/squat-bodyweight-start.webp` |
| 실존 인물 | 프롬프트가 특정 인물을 지정하지 않음(가상의 20대 후반 남성, 같은 사람 유지는 첫 생성 사진을 참고로 씀). 실제 사람 사진은 넣지 않는다고 정함. 우연히 닮은 사람이 있는지는 확인 못 함 | 낮음 | 없음(항의가 오면 바꿀 수 있게 원본·프롬프트 보관) | 설계 문서 1·2·6절 |
| 상표·로고 | 프롬프트에 "no logos, no text". 3장(랫풀다운·데드리프트·근육 그림)을 직접 봤을 때 로고·글자 없음. 나머지 136장은 직접 보지 않음. 기구 모양이 특정 회사 기계를 닮았는지는 확인 못 함 | 낮음 | 출시 전 전체 사진을 한 번 훑어 원판·기계·운동화의 글자·로고 확인 | `apps/app/public/guide/` |
| 사진 내용의 정확성 | 생성 쪽 검토 문서가 "정확성 검증을 마친 것은 아니다", 근육 그림이 뒤 근육을 앞에 칠했을 수 있다고 적음. 9장은 다시 만듦. 틀린 자세를 "올바른 자세"로 보이면 부상 책임 문제로 이어질 수 있음 | 중간 | 다시 만든 사진 반영 여부와 근육 그림 해부학 검토를 끝냄 | `originals/이미지_목록과_검토사항.md`, `D:/work-out-mate-data/guide-images/redo-images.md` |

## 2. 앱 안 문장의 출처

| 항목 | 상태 | 위험 | 해야 할 일 | 근거 위치/URL |
|---|---|---|---|---|
| 자세 안내 문장 | 모두 한국어로 다시 쓴 짧은 지시·요약 문장("~하시길 바랍니다"). 영어 논문 문장을 그대로 옮긴 곳은 없음(번역 인용 형태 아님) | 낮음 | 없음 | `packages/core/src/guide/data.ts` |
| 코치 근거 문장 | 쉬운 말 요약, 저자·연도를 쓰지 않는 규칙. 답 검사에서 입력에 없는 연도를 `citation`으로 걸러 냄 | 낮음 | 없음 | `packages/core/src/coach/evidence.ts:50`, `checkAnswer.ts:331` |
| 논문 그림·표 | 앱 자원에 논문 그림·표를 가져다 쓴 것 없음(사진은 모두 생성, 그림은 코드로 그림) | 낮음 | 없음 | `apps/app/public/`, `apps/app/src/figures/` |
| 논문 이름·저자 화면 노출 | 논문 79편 목록(`cite`, `title`, `doi`)은 코드에만 있고 "화면에는 쓰지 않는다". `FormGuide.tsx`는 `text`만 보임. 근거 출처 표(`EVIDENCE_BY_CHECK_SOURCES`, 예: "Kinoshita 외 2023")도 화면에 안 씀 | 낮음 | 화면에 출처를 보일 생각이면 그때 인용 범위를 다시 봄 | `packages/core/src/guide/papers.ts:3-5`, `apps/app/src/screens/FormGuide.tsx` |
| 논문 원문 파일 | 원문은 `D:/work-out-mate-data/papers`에만 있고 앱에 넣지 않음 | 낮음 | 앱 묶음에 원문이 들어가지 않게 유지 | `papers.ts` `file` 필드 |

## 3. 운동 사진 외 그림

| 항목 | 상태 | 위험 | 해야 할 일 | 근거 위치/URL |
|---|---|---|---|---|
| 막대 그림 | 각도 숫자로 코드가 직접 그리는 그림. 외부 그림 없음 | 낮음 | 없음 | `apps/app/src/figures/exerciseFigures.ts`, `geometry.ts` |
| 앱 아이콘 | "웃는 바벨" 로고. 2026-12-03 이 프로젝트에서 코드(SVG·Android 벡터)로 새로 그림(Claude와 함께 만듦). Capacitor 기본 아이콘은 교체됨. 비슷한 기존 로고가 있는지는 확인 못 함 | 낮음 | 상표 출원할 때 비슷한 도형 상표 검색 | 커밋 `c510234`, `apps/app/android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml`, `scripts/brand-assets.mjs` |
| 스플래시 | 검정 바탕 + 같은 로고. 같은 스크립트로 만듦 | 낮음 | 없음 | `apps/app/android/app/src/main/res/drawable*/splash.png` |
| 앱 글꼴 | Pretendard, Barlow Condensed. 라이선스 파일이 함께 있음(OFL로 보임, 본 조사 범위 밖) | 낮음 | 라이브러리 점검 문서에서 함께 확인 | `apps/app/src/assets/fonts/LICENSE-*.txt` |

## 4. 앱 이름·패키지 이름

| 항목 | 상태 | 위험 | 해야 할 일 | 근거 위치/URL |
|---|---|---|---|---|
| 같은 이름의 운동 앱 | **Google Play에 "Workout Mate: Gym Log & Plans"(패키지 `app.workoutmate`, 유료 Pro, 2026-11 갱신)가 이미 있음.** App Store에 "WorkoutMate - workout tracker"(저작권 표기 WORKOUT MATE PTY LTD)도 있음. 우리 앱 이름은 "Work Out Mate". 같은 분야·거의 같은 이름이라 스토어 심사(혼동 이름)나 상대의 항의 가능성 | **높음** | 출시 전에 이름을 바꾸거나, 바꾸지 않으면 변리사 검토. 바꾼다면 로고 글자("WORK OUT MATE")도 함께 | https://play.google.com/store/apps/details?id=app.workoutmate , https://apps.apple.com/app/workoutmate/id6459876988 |
| 등록 상표 | 웹 검색으로는 "WORKOUT MATE" 미국 등록 상표를 못 찾음(비슷한 TRAINING MATE, WORKOUT PARTNER, WORKOUT COMPANION 등은 등록). 호주 회사명 WORKOUT MATE PTY LTD 존재. 한국(KIPRIS)·미국(USPTO) 직접 검색은 확인 못 함 | 중간(확인 필요) | KIPRIS·USPTO·호주 IP에서 "WORKOUT MATE / 워크아웃메이트" 9류·41류·42류 검색 | https://trademark.justia.com/owners/training-mate-international-llc-5832147 |
| 패키지 이름 `com.workoutmate.app` | 같은 이름을 쓰는 앱은 못 찾음. 다만 `workoutmate.app` 도메인을 다른 회사가 씀 → 패키지 이름은 보통 자기 도메인을 뒤집어 쓰므로 남의 도메인처럼 보임. Play에 한 번 올리면 패키지 이름은 못 바꿈 | 중간 | 첫 업로드 전에 내 도메인 기준 이름으로 정함(이름을 바꾸면 함께) | `apps/app/capacitor.config.ts`, 위 검색 결과 |

## 5. 개인정보

| 항목 | 상태 | 위험 | 해야 할 일 | 근거 위치/URL |
|---|---|---|---|---|
| 영상·관절 데이터 저장 | 카메라 영상(MediaRecorder)·관절·결과를 폰의 IndexedDB에만 저장. 루틴마다 최근 3회는 전체 영상, 오래된 것은 지적 구간만. 갤러리에 안 나옴. `allowBackup="false"` | 낮음 | 처리방침에 보관 기간·방식 그대로 적음 | `apps/app/src/storage/idbMediaStore.ts`, `ConsentPrompt.tsx`, `AndroidManifest.xml:5` |
| 밖으로 보내는 것 | 앱 코드에 서버 전송 없음. CSP `connect-src 'self' blob: data:`로 외부 요청 차단. MediaPipe가 `odml.pa.googleapis.com/v1/log`로 보내는 기록은 코드로 막음. LLM 코치는 폰 안(llama.cpp)에서 돎. 바깥으로 나가는 것은 사용자가 누르는 "내보내기"(Documents 폴더에 파일 저장)뿐 | 낮음 | 처리방침에 "외부 전송 없음, 내보내기는 사용자 선택"을 적음. 새 버전 MediaPipe에서도 기록 차단이 유지되는지 시험(`selftest.ts`) 유지 | `apps/app/index.html:6`, `apps/app/src/platform/mediapipePose.ts:24-38`, `platform/llm.ts`, `platform/exportFile.ts` |
| 동의 화면 | `ConsentPrompt`: 영상 저장 안내 + 학습 데이터 사용 선택 동의(기본 꺼짐, 안 해도 기능 사용 가능, 설정에서 끌 수 있음, 버전 `v2`). 영상 전체 삭제 버튼 있음 | 낮음 | 상업 출시 때 학습 데이터를 실제로 회사가 받는다면 수집 항목·목적·보관 기간·제3자 제공을 따로 알리는 동의로 바꿔야 함(개인정보 보호법). 지금 문구는 "내보내기 전에는 폰 밖으로 안 나감"만 말함 | `apps/app/src/screens/ConsentPrompt.tsx`, `Settings.tsx:205` |
| 개인정보 처리방침 | **없음.** 프로젝트 문서·화면 어디에도 처리방침이 없음. Google Play는 카메라 같은 민감 권한을 쓰는 앱에 처리방침 URL과 데이터 보안 양식을 요구 | **높음** | 처리방침 작성·공개 URL 준비, 앱 설정 화면에 링크, Play 데이터 보안 양식 작성(수집 없음/기기 안 처리) | 검색: `개인정보 처리방침`, `privacy policy` 결과 없음 |
| 신체 영상의 민감성 | 운동하는 몸 영상은 민감하게 여겨질 수 있음. 폰 밖으로 안 나가 위험은 작음 | 낮음 | 처리방침에 명시 | 같은 곳 |

## 6. 건강·의료 표현

| 항목 | 상태 | 위험 | 해야 할 일 | 근거 위치/URL |
|---|---|---|---|---|
| 안전 면책 문구 | **앱 전체에 일반 면책 문구가 없음**("의료 조언이 아님", "통증·질환이 있으면 전문가와 상의", "운동 중 부상 책임" 같은 말). 운동별 안전 한 줄(예: 오버헤드 프레스 안전 바, 행잉 니 레이즈 "허리가 아프면 멈춰야 합니다")만 있음 | **높음** | 처음 켤 때·이용약관에 면책 문구, 앱 정보 화면에 상시 문구. 이용약관 작성 | `apps/app/src/screens/Placement.tsx:41,173`, `packages/core/src/exercises/equipment.ts:106` |
| 질환 관련 문장 | "8주 동안 했을 때 허리 통증이 있는 사람의 배 깊은 근육이 두꺼워졌습니다"(플랭크). 연구 결과를 과거형으로 쓴 것이라 치료 효과를 단정하진 않지만, 질환(허리 통증)과 운동 효과를 함께 말해 의료 효과 광고처럼 읽힐 수 있음 | 중간 | 문장 빼거나 "허리 통증이 있으면 먼저 전문가와 상의하시길 바랍니다"를 함께 둠. 스토어 설명에서 "허리 통증 개선" 같은 말 금지 | `packages/core/src/guide/data.ts:116` |
| 효과 문장 | "근육은 자랐습니다", "효과가 확인된 푸시업 연구는..." 등 근육 성장 결과 문장. 의료가 아닌 운동 효과이고 연구 결과로 씀 | 낮음 | 스토어 광고 문구에서 효과를 장담하지 않기 | `data.ts`(푸시업 등), `coach/evidence.ts:63` |
| 부상 위험 문장 | "어깨 충돌 위험과 연관된", "무릎 앞쪽이 아프다면 무리해서 깊이 내려가지 않으시길" 등. 위험 경고 쪽이라 문제 작음 | 낮음 | 없음 | `data.ts:79,137`, `evidence.ts:231` |
| 의료기기 해당 여부 | 자세 판정·코칭은 일반 건강관리(웰니스) 쪽으로 보이나, 통증·재활 목적을 내세우면 의료기기 소프트웨어 판단이 달라질 수 있음. 공식 판단은 확인 못 함 | 중간(확인 필요) | 마케팅에서 통증·재활·치료 목적을 내세우지 않기. 필요하면 식약처 "의료기기와 개인용 건강관리(웰니스) 제품 판단기준" 확인 | 확인 못 함 |
| 코치(LLM) 말 | 지어낸 원인·결과("무릎 부상 위험이 커졌습니다" 같은 말)를 거르는 검사가 있음 | 낮음 | 출시 전 답 검사 유지 | `packages/core/src/coach/fabrication.ts:552` |
