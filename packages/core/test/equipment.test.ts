import { describe, expect, it } from 'vitest';
import {
  inV2CoachScope,
  equipmentsOf,
  exerciseLabel,
  isUnilateral,
  resolveEquipment,
  safetyNote,
  weightFieldLabel,
} from '../src/exercises/equipment';
import type { ExerciseId } from '../src/exercises/definitions';

const NEW_IDS = ['shoulderPress', 'overheadPress', 'overheadTricepsExtension'] as const;
const NEW_IDS_2 = ['oneArmRow', 'bulgarianSplitSquat', 'hipThrust'] as const;
type NewId =
  | (typeof NEW_IDS)[number] | (typeof NEW_IDS_2)[number] | 'invertedRow' | 'inclineDumbbellPress' | 'preacherCurl'
  | 'hangingKneeRaise' | 'sidePlank' | 'calfRaise' | 'nordicCurl' | 'gluteBridge' | 'oneArmLatPulldown';

describe('equipment: 도구 모델', () => {
  it('옛 기록·알 수 없는 값을 해석한다', () => {
    expect(resolveEquipment('squat', undefined, 60)).toBe('barbell');
    expect(resolveEquipment('squat', undefined, undefined)).toBe('bodyweight');
    expect(resolveEquipment('romanianDeadlift', undefined, 60)).toBe('barbell');
    expect(resolveEquipment('dumbbellCurl', 'kettlebell', 10)).toBe('dumbbell');
    expect(resolveEquipment('squat', 'dumbbell', undefined)).toBe('dumbbell');
  });

  it('학습 이름', () => {
    expect(exerciseLabel('squat', 'barbell')).toBe('바벨 스쿼트');
    expect(exerciseLabel('squat', 'dumbbell')).toBe('고블릿 스쿼트');
    expect(exerciseLabel('romanianDeadlift', 'barbell')).toBe('바벨 루마니안 데드리프트');
    expect(exerciseLabel('lunge', 'bodyweight')).toBe('런지');
  });

  it('한쪽 여부·무게 칸·안전 안내·계획 2 학습 범위', () => {
    expect(isUnilateral('dumbbellCurl', 'dumbbell')).toBe(true);
    expect(isUnilateral('dumbbellCurl', 'barbell')).toBe(false);
    expect(weightFieldLabel('dumbbellBench', 'dumbbell')).toBe('덤벨 합계(kg)');
    expect(weightFieldLabel('squat', 'dumbbell')).toBe('덤벨 무게(kg)');
    expect(weightFieldLabel('lunge', 'bodyweight')).toBeNull();
    expect(safetyNote('dumbbellBench', 'barbell')).toBe('안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다.');
    expect(safetyNote('dumbbellBench', 'dumbbell')).toBeNull();
    expect(inV2CoachScope('squat', 'bodyweight')).toBe(true);
    expect(inV2CoachScope('romanianDeadlift', 'dumbbell')).toBe(false);
  });

  it('기존 17개 운동의 기본 도구 이름이 기존 학습 이름과 같다', () => {
    const expected: Record<Exclude<ExerciseId, NewId>, string> = {
      squat: '바벨 스쿼트',
      pushup: '푸시업',
      dumbbellBench: '덤벨 벤치프레스',
      pullup: '턱걸이',
      negative: '네거티브',
      deadHang: '매달리기',
      plank: '플랭크',
      lunge: '런지',
      dumbbellFly: '덤벨 플라이',
      lateralRaise: '사이드 레터럴 레이즈',
      dumbbellCurl: '덤벨 컬',
      hammerCurl: '해머 컬',
      ropePushdown: '로프 트라이셉스 푸시다운',
      latPulldown: '랫풀다운',
      tbarRow: '티바로우',
      romanianDeadlift: '바벨 루마니안 데드리프트',
      deadlift: '바벨 데드리프트',
    };
    for (const [id, name] of Object.entries(expected) as [ExerciseId, string][]) {
      const def = equipmentsOf(id)[0]!;
      expect(exerciseLabel(id, def)).toBe(name);
      expect(inV2CoachScope(id, def)).toBe(true);
    }
  });

  it('새 운동 세 개: 도구·이름·무게 칸·안전 안내, 계획 2 학습 범위 밖', () => {
    expect(equipmentsOf('shoulderPress')).toEqual(['dumbbell']);
    expect(equipmentsOf('overheadPress')).toEqual(['barbell']);
    expect(equipmentsOf('overheadTricepsExtension')).toEqual(['dumbbell']);
    expect(exerciseLabel('shoulderPress', 'dumbbell')).toBe('덤벨 숄더 프레스');
    expect(exerciseLabel('overheadPress', 'barbell')).toBe('바벨 오버헤드 프레스');
    expect(exerciseLabel('overheadTricepsExtension', 'dumbbell')).toBe('덤벨 오버헤드 트라이셉스 익스텐션');
    expect(weightFieldLabel('shoulderPress', 'dumbbell')).toBe('덤벨 합계(kg)');
    expect(weightFieldLabel('overheadPress', 'barbell')).toBe('무게(kg)');
    expect(weightFieldLabel('overheadTricepsExtension', 'dumbbell')).toBe('덤벨 무게(kg)');
    expect(safetyNote('overheadTricepsExtension', 'dumbbell')).toBe('덤벨이 머리 뒤로 지나갑니다. 팔꿈치를 굽힐 때 덤벨을 천천히 내려야 합니다.');
    expect(safetyNote('shoulderPress', 'dumbbell')).toBeNull();
    expect(safetyNote('overheadPress', 'barbell')).toBeNull();
    for (const id of NEW_IDS) {
      for (const eq of equipmentsOf(id)) {
        expect(inV2CoachScope(id, eq), id).toBe(false);
        expect(isUnilateral(id, eq), id).toBe(false);
      }
    }
  });

  it('새 운동 세 개(원암 로우·불가리안·힙 쓰러스트): 도구·이름·무게 칸·한쪽, 계획 2 학습 범위 밖', () => {
    expect(equipmentsOf('oneArmRow')).toEqual(['dumbbell']);
    expect(equipmentsOf('bulgarianSplitSquat')).toEqual(['bodyweight', 'dumbbell', 'barbell']);
    expect(equipmentsOf('hipThrust')).toEqual(['barbell', 'dumbbell']);
    expect(exerciseLabel('oneArmRow', 'dumbbell')).toBe('원암 덤벨 로우');
    expect(exerciseLabel('bulgarianSplitSquat', 'bodyweight')).toBe('불가리안 스플릿 스쿼트');
    expect(exerciseLabel('bulgarianSplitSquat', 'dumbbell')).toBe('덤벨 불가리안 스플릿 스쿼트');
    expect(exerciseLabel('bulgarianSplitSquat', 'barbell')).toBe('바벨 불가리안 스플릿 스쿼트');
    expect(exerciseLabel('hipThrust', 'barbell')).toBe('바벨 힙 쓰러스트');
    expect(exerciseLabel('hipThrust', 'dumbbell')).toBe('덤벨 힙 쓰러스트');
    expect(weightFieldLabel('oneArmRow', 'dumbbell')).toBe('덤벨 무게(kg)');
    expect(weightFieldLabel('hipThrust', 'dumbbell')).toBe('덤벨 무게(kg)');
    expect(weightFieldLabel('hipThrust', 'barbell')).toBe('무게(kg)');
    expect(weightFieldLabel('bulgarianSplitSquat', 'dumbbell')).toBe('덤벨 합계(kg)');
    expect(weightFieldLabel('bulgarianSplitSquat', 'bodyweight')).toBeNull();
    for (const id of NEW_IDS_2) {
      for (const eq of equipmentsOf(id)) {
        expect(inV2CoachScope(id, eq), `${id} ${eq}`).toBe(false);
        expect(isUnilateral(id, eq), `${id} ${eq}`).toBe(id !== 'hipThrust');
        expect(safetyNote(id, eq), `${id} ${eq}`).toBeNull();
      }
    }
  });

  it('새 운동(인버티드 로우·인클라인 덤벨 프레스·프리처 컬): 도구·이름·무게 칸·한쪽·안전 안내, 계획 2 학습 범위 밖', () => {
    expect(equipmentsOf('invertedRow')).toEqual(['bodyweight']);
    expect(equipmentsOf('inclineDumbbellPress')).toEqual(['dumbbell']);
    expect(equipmentsOf('preacherCurl')).toEqual(['dumbbell']);
    expect(exerciseLabel('invertedRow', 'bodyweight')).toBe('인버티드 로우');
    expect(exerciseLabel('inclineDumbbellPress', 'dumbbell')).toBe('인클라인 덤벨 프레스');
    expect(exerciseLabel('preacherCurl', 'dumbbell')).toBe('덤벨 프리처 컬');
    expect(weightFieldLabel('invertedRow', 'bodyweight')).toBeNull();
    expect(weightFieldLabel('inclineDumbbellPress', 'dumbbell')).toBe('덤벨 합계(kg)');
    expect(weightFieldLabel('preacherCurl', 'dumbbell')).toBe('덤벨 무게(kg)');
    expect(isUnilateral('invertedRow', 'bodyweight')).toBe(false);
    expect(isUnilateral('inclineDumbbellPress', 'dumbbell')).toBe(false);
    expect(isUnilateral('preacherCurl', 'dumbbell')).toBe(true);
    expect(safetyNote('invertedRow', 'bodyweight')).toBe(
      '튼튼한 바나 받침을 써야 합니다. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인해야 합니다.',
    );
    expect(safetyNote('inclineDumbbellPress', 'dumbbell')).toBeNull();
    expect(safetyNote('preacherCurl', 'dumbbell')).toBeNull();
    for (const id of ['invertedRow', 'inclineDumbbellPress', 'preacherCurl'] as const) {
      for (const eq of equipmentsOf(id)) expect(inV2CoachScope(id, eq), `${id} ${eq}`).toBe(false);
    }
  });
});

describe('번갈아 방식과 한쪽 판단', () => {
  it('번갈아 방식은 한쪽 운동이 아니다', () => {
    expect(isUnilateral('dumbbellCurl', 'dumbbell', 'alternating')).toBe(false);
    expect(isUnilateral('hammerCurl', 'dumbbell', 'alternating')).toBe(false);
    expect(isUnilateral('dumbbellCurl', 'dumbbell', 'standard')).toBe(true);
    expect(isUnilateral('dumbbellCurl', 'dumbbell')).toBe(true);
  });
});
