# "올바른 자세 보기" 운동 사진 만들기 (생성형 AI)

- 날짜: 2026-12-16
- 쓰는 곳: "올바른 자세 보기" 화면 맨 위의 운동 그림. 나중에 쉬는 시간 화면의 다음 운동 그림도 이 사진으로 바꿀 수 있다
- 정한 것: 실수 비교 그림은 넣지 않는다. 운동마다 **맞는 자세만** 보인다
  - 반복 운동은 시작·끝 두 장, 버티는 운동(매달리기·플랭크·사이드 플랭크)은 한 장
- 지금 막대 그림(`apps/app/src/figures/`)은 사진이 준비될 때까지 자리를 채운다

## 1. 모든 사진에 공통으로 지킬 것

| 항목 | 정한 값 |
|---|---|
| 사람 | 같은 한 사람으로 모든 사진을 만든다. 20~30대 성인, 보통 근육형 체격 |
| 옷 | 무늬 없는 진회색 반팔 티셔츠, 검정 반바지, 흰 운동화. 글자·로고 없음 |
| 배경 | 밝은 회색 민무늬 스튜디오 벽과 바닥. 다른 사람·거울·창문 없음 |
| 조명 | 부드러운 정면 조명, 그림자 약하게 |
| 보는 방향 | 아래 표의 "보기"를 따른다. 옆모습은 사람이 **그림 오른쪽**을 본다(앱 그림과 같은 방향) |
| 화면 안 | 머리부터 발끝까지, 도구까지 다 보이게. 위아래로 조금 여백 |
| 크기 | 정사각형 1024×1024, PNG |
| 글자 | 사진 안에 글자·숫자·워터마크를 넣지 않는다 |
| 사진 느낌 | 실제 사진처럼(photorealistic). 그림·만화 느낌 아님 |

같은 사람을 유지하는 방법
- 첫 사진(스쿼트 시작)을 마음에 들게 만든 뒤, 그 사진을 다음 사진들의 참고 이미지로 넣고 "같은 사람, 같은 옷"이라고 적는다.
- PC에서 직접 생성할 때는 seed를 고정하고 얼굴·옷 설명을 바꾸지 않는다.

## 2. 프롬프트 쓰는 법

영어로 넣는 편이 자세가 더 정확하게 나온다. 아래 **공통 앞부분** + 표의 **자세 부분**을 이어 붙인다.

공통 앞부분(그대로 복사):

```
Photorealistic fitness instruction photo, one athletic adult man in his late 20s, plain dark gray t-shirt, black shorts, white sneakers, no logos, plain light gray studio background and floor, soft even lighting, full body visible from head to feet including equipment, square 1:1, no text, no watermark, correct exercise technique.
```

PC에서 Stable Diffusion으로 만들 때만 쓰는 제외 문구(negative prompt):

```
text, watermark, logo, extra limbs, extra fingers, missing fingers, deformed hands, twisted joints, bent spine, cropped feet, cropped head, mirror, other people, cartoon, illustration, blurry
```

## 3. 사진 목록 (기본 도구, 61장)

"주로 쓰는 근육 / 함께 쓰는 근육" 칸은 앱의 근육 데이터(`packages/core/src/guide/muscles.ts`, 논문 근거)와 같다. 굵은 글씨가 주로 쓰는 근육이다.
- 사진을 만들 때는 이 근육이 **가려지지 않게** 한다. 예: 팔 운동은 팔이, 엉덩이·허벅지 운동은 다리 옆선이 잘 보이는 각도.
- 근육 이름은 사진에 쓰지 않는다. 앱이 사진 바로 아래에 글로 보인다.
- 매달리기·행잉 니 레이즈는 논문 근거가 없어 근육 줄을 보이지 않는다.

파일 이름: `<운동 id>-<도구>-start.png` / `-end.png` / 버티기는 `-hold.png`

| 운동 | 주로 쓰는 근육 / 함께 쓰는 근육 | 보기 | 장면 | 자세 부분(프롬프트에 이어 붙임) | 확인할 점 |
|---|---|---|---|---|---|
| 맨몸 스쿼트 `squat-bodyweight` | **허벅지 앞, 엉덩이** / 허벅지 안쪽 | 옆 | start | side view profile facing right, standing tall, feet shoulder-width, arms extended forward at shoulder height | 똑바로 섬, 허리 자연스러운 곡선 |
| | | | end | side view profile facing right, bottom of a bodyweight squat, thighs parallel to the floor, hips pushed back, torso leaning forward parallel to the shins, heels flat, arms forward for balance | 허벅지 바닥과 평행, 뒤꿈치 바닥에 붙음 |
| 푸시업 `pushup-bodyweight` | **가슴, 팔 뒤쪽** / 날개뼈 옆 근육 | 옆 | start | side view facing right, high plank push-up position, hands under shoulders, arms straight, body in one straight line from head to heels | 엉덩이 처짐·솟음 없음 |
| | | | end | side view facing right, bottom of a push-up, chest just above the floor, elbows bent about 45 degrees from the torso, body in one straight line | 가슴이 바닥 바로 위 |
| 덤벨 벤치프레스 `dumbbellBench-dumbbell` | **가슴, 어깨 앞쪽, 팔 뒤쪽** / 어깨 옆쪽 | 옆 | start | side view, lying on a flat bench, feet flat on the floor, two dumbbells pressed straight up above the chest, arms extended | 머리·어깨·엉덩이 벤치에 붙음 |
| | | | end | side view, lying on a flat bench, dumbbells lowered to chest level, elbows bent below the bench line, feet flat on the floor | 덤벨이 가슴 높이 |
| 턱걸이 `pullup-bodyweight` | **등 넓은 근육, 팔 앞쪽** / 어깨 뒤쪽, 등 가운데 | 정면 | start | front view, hanging from a pull-up bar with an overhand grip slightly wider than shoulders, arms fully straight, legs straight together | 팔꿈치 끝까지 폄 |
| | | | end | front view, top of a pull-up, chin clearly above the bar, elbows fully bent, body straight | 턱이 봉 위 |
| 네거티브 `negative-bodyweight` | **등 넓은 근육** | 정면 | start | front view, holding the top position of a pull-up, chin above the bar, elbows fully bent, feet off the ground | 꼭대기 자세 |
| | | | end | front view, slowly lowered to a full hang from the pull-up bar, arms fully straight | 팔 다 펴짐 |
| 매달리기 `deadHang-bodyweight` | 근거 없음 | 정면 | hold | front view, dead hang from a pull-up bar, overhand grip, arms fully straight, body still and vertical, looking forward | 팔꿈치 폄, 몸 흔들림 없음 |
| 플랭크 `plank-bodyweight` | **배 앞쪽, 옆구리** / 어깨 앞쪽 | 옆 | hold | side view facing right, forearm plank, elbows directly under shoulders, forearms and toes on the floor, body in one straight line from head to heels, neutral head | 일직선, 팔꿈치가 어깨 아래 |
| 런지 `lunge-bodyweight` | **허벅지 앞, 엉덩이** / 허벅지 안쪽, 엉덩이 옆 | 옆 | start | side view facing right, standing tall, feet hip-width apart, hands on hips | 똑바로 섬 |
| | | | end | side view facing right, forward lunge bottom position, front thigh parallel to the floor, front shin nearly vertical, back knee just above the floor, torso upright, hands on hips | 앞 정강이 거의 수직, 뒷무릎 바닥 가까이 |
| 덤벨 플라이 `dumbbellFly-dumbbell` | **가슴, 어깨 앞쪽** / 팔 앞쪽 | 위에서 비스듬히 | start | high angle view from above the feet, lying on a flat bench, two dumbbells held straight above the chest, palms facing each other, elbows slightly bent | 팔꿈치 살짝 굽힘 |
| | | | end | high angle view from above the feet, lying on a flat bench, arms opened wide to the sides in an arc, upper arms parallel to the floor, elbows slightly bent | 위팔이 바닥과 나란함 |
| 사이드 레터럴 레이즈 `lateralRaise-dumbbell` | **어깨 옆쪽** / 어깨 뒤쪽, 어깨 앞쪽 | 정면 | start | front view, standing tall, light dumbbells at the sides of the thighs, palms facing in | 상체 곧게 |
| | | | end | front view, standing tall, arms raised out to the sides until upper arms are parallel to the floor, elbows almost straight, wrists in line with forearms | 위팔 수평, 어깨 으쓱 없음 |
| 덤벨 컬 `dumbbellCurl-dumbbell` | **팔 앞쪽** / 아래팔 | 옆 | start | side view facing right, standing, knees slightly bent, arms straight down by the torso, dumbbells with palms facing forward | 팔꿈치 거의 다 폄 |
| | | | end | side view facing right, standing, elbows fully bent curling the dumbbells to the shoulders, upper arms staying at the sides of the torso | 위팔이 몸통 옆에 고정 |
| 해머 컬 `hammerCurl-dumbbell` | **팔 앞쪽, 아래팔** | 옆 | start | side view facing right, standing, arms straight down, dumbbells held with a neutral grip, thumbs pointing forward | 엄지가 앞 |
| | | | end | side view facing right, standing, elbows fully bent, dumbbells at the shoulders with a neutral grip, upper arms at the sides | 위팔 고정 |
| 로프 트라이셉스 푸시다운 `ropePushdown-cable` | **팔 뒤쪽** | 옆 | start | side view facing a cable machine, standing upright, rope attachment from a high pulley, elbows bent about 90 degrees, upper arms pinned to the sides | 위팔 몸통에 붙음 |
| | | | end | side view facing a cable machine, standing upright, elbows fully straightened pushing the rope down to the thighs, upper arms still at the sides | 팔꿈치 끝까지 폄 |
| 랫풀다운 `latPulldown-cable` | **등 넓은 근육** / 등 가운데, 팔 앞쪽 | 옆 | start | side view, seated at a lat pulldown machine, thighs under the pad, arms fully extended overhead holding the wide bar | 팔 끝까지 폄, 엉덩이 의자에 붙음 |
| | | | end | side view, seated at a lat pulldown machine, bar pulled down in front of the head to the upper chest, elbows down and back, torso slightly leaning back | 바가 가슴 가운데 |
| 원암 랫풀다운 `oneArmLatPulldown-cable` | (근육 칸 비움: 본문 읽은 논문 없음) | 옆 | start | Same man, same outfit as the reference image. Side view, the man faces the right side of the image. Single-arm lat pulldown: seated at a lat pulldown machine, thighs under the knee pad, feet flat on the floor, torso upright. His right arm (the arm closest to the camera) is fully extended straight overhead, holding a single D-handle attached to the high cable pulley. His left hand rests on his left thigh. Shoulders level, back straight, no leaning | 카메라 쪽 팔로 당김, 한 손 D자 손잡이(긴 바 아님) |
| | | | end | Same man, same outfit as the reference image. Side view, the man faces the right side of the image. Single-arm lat pulldown: seated at a lat pulldown machine, thighs under the knee pad, feet flat on the floor. His right arm (the arm closest to the camera) has pulled the single D-handle down to shoulder height, elbow bent and driven down and back close to the side of the ribs. His left hand rests on his left thigh. Torso stays upright with only a very slight lean back, no twisting, no swinging | 몸통 크게 젖히지 않음(앱이 몸통 반동으로 판정), 이 사진이 고르기 창 작은 사진 |
| 티바로우 `tbarRow-barbell` | **등 넓은 근육** / 허리 근육 | 옆 | start | side view, landmine T-bar row, hips hinged with torso bent forward about 45 degrees, back flat, arms straight holding the handle | 허리 곧게 |
| | | | end | side view, landmine T-bar row, handle pulled to the chest, elbows bent and behind the torso, back flat | 바가 가슴 쪽 |
| 바벨 루마니안 데드리프트 `romanianDeadlift-barbell` | **허벅지 뒤, 엉덩이** / 허리 근육 | 옆 | start | side view facing right, standing tall holding a barbell at the thighs, knees slightly bent, feet hip-width | 무릎 살짝 굽힘 |
| | | | end | side view facing right, Romanian deadlift bottom, hips pushed far back, back flat, barbell lowered just below the knees close to the legs, knees slightly bent | 등 곧게, 바가 무릎 아래 |
| 바벨 데드리프트 `deadlift-barbell` | **엉덩이, 허벅지 뒤, 허리 근육** / 허벅지 앞 | 옆 | start | side view facing right, conventional deadlift setup, barbell on the floor over mid-foot close to the shins, hips above knees, back flat, arms straight | 바가 발 중앙 위, 등 곧게 |
| | | | end | side view facing right, deadlift lockout, standing tall with hips and knees fully extended, barbell at the thighs, shoulders back | 엉덩이·무릎 다 폄 |
| 덤벨 숄더 프레스 `shoulderPress-dumbbell` | **어깨 앞쪽, 어깨 옆쪽** / 승모근 윗부분 | 정면 | start | front view, seated on an upright bench with back support, dumbbells at shoulder height, forearms vertical | 아래팔 수직 |
| | | | end | front view, seated on an upright bench, dumbbells pressed overhead directly above the shoulders, elbows fully extended | 팔 끝까지 폄 |
| 바벨 오버헤드 프레스 `overheadPress-barbell` | **어깨 앞쪽, 어깨 옆쪽** / 팔 뒤쪽, 승모근 윗부분 | 옆 | start | side view facing right, standing, barbell racked at the front of the shoulders at collarbone height, forearms vertical, grip slightly wider than shoulders | 바가 쇄골 앞 |
| | | | end | side view facing right, standing, barbell pressed overhead with elbows locked, bar slightly behind the head over mid-foot, body straight | 바가 머리 위 살짝 뒤 |
| 덤벨 오버헤드 트라이셉스 익스텐션 `overheadTricepsExtension-dumbbell` | **팔 뒤쪽** | 옆 | start | side view facing right, standing, holding one dumbbell with both hands straight overhead, arms extended | 팔 머리 위로 폄 |
| | | | end | side view facing right, standing, dumbbell lowered behind the head, elbows deeply bent and pointing up, upper arms close to the head | 팔꿈치 깊이 굽힘, 위팔 고정 |
| 원암 덤벨 로우 `oneArmRow-dumbbell` | **등 가운데** / 승모근 윗부분, 승모근 아랫부분 | 옆 | start | side view, one knee and one hand on a flat bench, back flat and parallel to the floor, other arm hanging straight down holding a dumbbell | 등 바닥과 나란함 |
| | | | end | side view, one knee and one hand on a flat bench, dumbbell rowed up to the side of the torso, elbow bent and pulled back | 팔꿈치 뒤로 당김 |
| 불가리안 스플릿 스쿼트 `bulgarianSplitSquat-bodyweight` | **허벅지 앞** / 허리 근육, 허벅지 뒤, 엉덩이 | 옆 | start | side view facing right, rear foot instep resting on a bench behind, front foot about one leg length in front, standing tall | 뒷발등이 벤치 위 |
| | | | end | side view facing right, rear foot on a bench behind, lowered until the front thigh is parallel to the floor, back knee just above the floor, torso slightly forward | 앞 허벅지 평행 |
| 바벨 힙 쓰러스트 `hipThrust-barbell` | **엉덩이** / 엉덩이 옆 | 옆 | start | side view, upper back resting on the edge of a bench, seated on the floor with knees bent, barbell with a pad across the hips | 등 위쪽이 벤치에 |
| | | | end | side view, hip thrust top, hips raised until thighs are parallel to the floor, shins vertical, upper back on the bench, barbell on the hips | 허벅지 수평, 정강이 수직 |
| 인버티드 로우 `invertedRow-bodyweight` | **등 넓은 근육, 등 가운데, 어깨 뒤쪽** / 팔 앞쪽 | 옆 | start | side view, lying under a bar set at hip height, overhand grip, arms straight, knees bent 90 degrees with feet flat on the floor, body straight from shoulders to knees | 몸이 어깨~무릎 일직선 |
| | | | end | side view, inverted row top, chest pulled up to the bar, elbows bent, body straight from shoulders to knees | 가슴이 바에 |
| 인클라인 덤벨 프레스 `inclineDumbbellPress-dumbbell` | **가슴 위쪽, 어깨 앞쪽** / 가슴 아래쪽, 승모근 윗부분 | 옆 | start | side view, lying on an incline bench at 45 degrees, feet flat on the floor, dumbbells pressed straight up above the upper chest | 벤치 약 45도 |
| | | | end | side view, incline bench at 45 degrees, dumbbells lowered to upper chest level, elbows bent below the bench line | 덤벨이 가슴 높이 |
| 덤벨 프리처 컬 `preacherCurl-dumbbell` | **팔 앞쪽** / 팔 앞쪽 깊은 근육 | 옆 | start | side view, seated at a preacher curl bench, back of one upper arm on the pad, elbow almost fully extended, palm up holding a dumbbell | 팔꿈치 거의 다 폄 |
| | | | end | side view, seated at a preacher curl bench, dumbbell curled up until the forearm is vertical, upper arm staying on the pad | 아래팔 수직 |
| 행잉 니 레이즈 `hangingKneeRaise-bodyweight` | 근거 없음 | 옆 | start | side view facing right, hanging from a pull-up bar, arms straight, legs straight down | 팔 폄 |
| | | | end | side view facing right, hanging from a pull-up bar, knees raised up to hip height or higher, knees bent, torso still | 무릎이 엉덩이 높이 이상 |
| 사이드 플랭크 `sidePlank-bodyweight` | **옆구리** / 배 앞쪽, 허리 근육 | 정면 | hold | front view facing the camera, side plank on the left forearm, elbow bent 90 degrees directly under the shoulder, legs straight with feet stacked, hips lifted so shoulders, hips and ankles form one straight line | 어깨·엉덩이·발목 일직선 |
| 카프 레이즈 `calfRaise-bodyweight` | **종아리** / 종아리 깊은 근육 | 옆 | start | side view facing right, standing on the edge of a step with the balls of the feet, heels lowered below the step, knees straight, one hand lightly on a wall | 뒤꿈치 끝까지 내림 |
| | | | end | side view facing right, standing on the edge of a step, heels raised as high as possible onto the balls of the feet, knees straight | 뒤꿈치 끝까지 듦 |
| 노르딕 햄스트링 컬 `nordicCurl-bodyweight` | **허벅지 뒤** / 허벅지 안쪽 가는 근육 | 옆 | start | side view facing right, kneeling upright on a soft pad, ankles anchored under a strap behind, thighs and torso vertical, arms crossed near the chest | 허벅지·상체 세움 |
| | | | end | side view facing right, kneeling on a pad with ankles anchored, body leaning far forward in one straight line from knees to head, hands ready near the floor | 엉덩이 접히지 않음 |
| 글루트 브리지 `gluteBridge-bodyweight` | **엉덩이, 허벅지 뒤** / 허리 근육 | 옆 | start | side view, lying on the back on the floor, knees bent, feet flat hip-width apart, arms by the sides palms down | 무릎 세움 |
| | | | end | side view, glute bridge top, hips lifted until shoulders, hips and knees are nearly in one straight line, feet flat, arms on the floor | 어깨·엉덩이·무릎 거의 일직선 |

## 4. 도구별 추가 사진 (기본 61장 다음에)

루틴에서 도구를 바꾸면 그 도구의 사진을 보인다. 자세 부분의 도구 말만 바꿔 만든다.

| 운동 | 추가 도구 | 바꿀 말 |
|---|---|---|
| 스쿼트 | 바벨, 덤벨 | `barbell on the upper back` / `one dumbbell held vertically at the chest (goblet)` |
| 벤치프레스 | 바벨 | `barbell` 대신 dumbbells, 바가 가슴 높이 |
| 런지 | 덤벨, 바벨 | `dumbbells at the sides` / `barbell on the upper back` |
| 덤벨 컬 | 바벨 | `barbell with an underhand grip` |
| 루마니안 데드리프트 | 덤벨 | `dumbbells in front of the thighs` |
| 불가리안 스플릿 스쿼트 | 덤벨, 바벨 | `dumbbells at the sides` / `barbell on the upper back` |
| 힙 쓰러스트 | 덤벨 | `one dumbbell on the hips` |
| 카프 레이즈 | 덤벨 | `one dumbbell held at the side` |

## 4-1. 근육 강조 사진 (선택, 나중에)

맞는 자세 사진과 따로, 주로 쓰는 근육 자리를 색으로 칠한 사진을 근육 근거가 있는 운동 29개에 한 장씩 더 만들 수 있다(29장).
- 프롬프트 끝에 붙임: `the {근육 영어 이름} highlighted with a soft semi-transparent red glow, rest of the body natural`
  - 근육 영어 이름 예: 허벅지 앞 quadriceps, 엉덩이 glutes, 허벅지 뒤 hamstrings, 가슴 chest (pectoralis major), 가슴 위쪽 upper chest, 등 넓은 근육 lats (latissimus dorsi), 등 가운데 middle back (rhomboids, middle trapezius), 어깨 앞쪽 front deltoid, 어깨 옆쪽 side deltoid, 어깨 뒤쪽 rear deltoid, 팔 앞쪽 biceps, 팔 뒤쪽 triceps, 아래팔 forearms, 배 앞쪽 rectus abdominis, 옆구리 obliques, 허리 근육 lower back (erector spinae), 종아리 calves, 승모근 윗부분 upper trapezius
- 생성형 AI는 근육 위치를 자주 틀리게 칠한다. 칠한 자리가 위 칸의 근육과 맞는지 꼭 확인한다. 틀린 자리를 칠한 사진은 자세가 틀린 사진만큼 해롭다.
- 처음에는 이 사진 없이 근육을 글로만 보여도 된다.

## 5. 받은 사진 확인 (한 장씩)

- [ ] 표의 "확인할 점"이 사진에서 맞는가(각도·위치)
- [ ] 손가락 수, 관절 방향, 도구 쥔 모양이 자연스러운가
- [ ] 머리부터 발끝, 도구까지 잘리지 않았는가
- [ ] 같은 사람·같은 옷인가
- [ ] 글자·로고·워터마크가 없는가
- [ ] 옆모습이면 그림 오른쪽을 보는가
- [ ] 주로 쓰는 근육 자리가 가려지지 않고 보이는가

틀린 사진은 지우고 다시 만든다. 그럴듯하지만 자세가 틀린 사진이 가장 위험하다. "올바른 자세"로 보여 주는 화면이기 때문이다.

## 6. 저장과 라이선스

- 만든 원본은 `D:/work-out-mate-data/guide-images/`에 모은다. 확인을 통과한 것만 앱에 넣는다.
  - 앱에 넣을 때는 webp로 줄인다(긴 변 640px)
  - 넣는 자리는 `apps/app/public/guide/`
- 실제 사람 사진(본인·지인)은 넣지 않는다. 생성한 사진만 쓴다.
- 쓰는 서비스나 모델의 이용 약관에서 **생성물을 상업적으로 써도 되는지** 확인하고, 아래 기록 줄에 적는다.
  - 상업 출시 가능성이 있다.
  - 모델을 PC에서 돌릴 경우 모델 파일의 라이선스도 같은 기준으로 확인한다.

기록:

| 날짜 | 서비스·모델 | 약관에서 확인한 내용 | 만든 사진 |
|---|---|---|---|
| | | | |

## 7. 사진이 준비되면 (앱 쪽 할 일)

- "올바른 자세 보기" 화면 구성
  - 운동 사진(시작 → 끝)
  - 주로 쓰는 근육 / 함께 쓰는 근육 줄(`formGuideFor`의 `muscles`, 비어 있는 줄은 숨김)
  - 촬영 안내 한 줄
  - "준비 자세 / 움직임 요령 / 흔한 실수" 문장(`formGuideFor`)
- 사진이 없는 운동·도구는 지금 막대 그림을 보인다.
- 사진의 화면 읽기 이름: "<운동 이름> 시작 자세", "<운동 이름> 끝 자세"
