import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CSSProperties } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { ApiError } from '../../api/client.ts';
import { saveCriteria } from '../../api/criteria.ts';
import { LockIcon } from '../../components/icons.tsx';
import type { Preset, ScoreItem } from '../../constants/score.ts';
import {
  activeItems,
  isValidWeights,
  presetWeights,
  setWeight,
  totalWeight,
  WEIGHT_STEP,
} from '../../utils/weights.ts';
import styles from './Onboarding.module.css';
import {
  firstMissingStep,
  ONBOARDING_PATH,
  useOnboarding,
} from './onboardingState.ts';
import OnboardingScreen from './OnboardingScreen.tsx';

const PRESET_TABS: { preset: Exclude<Preset, 'CUSTOM'>; label: string }[] = [
  { preset: 'BALANCED', label: '균형형' },
  { preset: 'VALUE', label: '가성비' },
  { preset: 'COMMUTE', label: '출퇴근' },
  { preset: 'LIFE', label: '생활형' },
];

const ITEM_LABEL: Record<ScoreItem, string> = {
  price: '가격',
  commute: '출퇴근',
  amenity: '생활 시설',
};

// 기준을 저장한 뒤 갈 곳: B1 집 확인하기 (PRD 9.2)
const AFTER_SAVE_PATH = '/check';

// 저장 입력 오류(400 INVALID_INPUT)의 필드 경로를 고칠 수 있는 앞 단계로 잇는다.
// weights 오류는 이 화면에서 고친다
function fixStep(error: unknown): { path: string; label: string } | null {
  if (!(error instanceof ApiError)) return null;
  const fields = error.errors.map((e) => e.field);
  if (fields.some((f) => f.startsWith('workplace')))
    return {
      path: ONBOARDING_PATH.WORKPLACE,
      label: '회사 위치 다시 고르기 ›',
    };
  if (fields.includes('amenities'))
    return { path: ONBOARDING_PATH.AMENITIES, label: '시설 다시 고르기 ›' };
  return null;
}

// A4 중요도 설정 (+ A4S 시설 건너뜀)
export default function WeightsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { draft, update } = useOnboarding();
  const save = useMutation({
    mutationFn: saveCriteria,
    onSuccess: async () => {
      // 기준이 생겼으니 홈이 "기준 있음"으로 바뀌고 B1이 새 건물 종류를 쓰도록 다시 받는다
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['criteria'] });
      navigate(AFTER_SAVE_PATH, { replace: true });
    },
  });

  const missing = firstMissingStep(draft);
  if (missing) return <Navigate to={missing} replace />;

  const hasAmenities = draft.amenities.length > 0;
  const items = activeItems(hasAmenities);
  // 시설을 건너뛰었으면 생활 시설 비중이 0이라 생활형 프리셋은 의미가 없어서 뺀다
  const presetTabs = hasAmenities
    ? PRESET_TABS
    : PRESET_TABS.filter(({ preset }) => preset !== 'LIFE');
  const { weights } = draft;
  const total = totalWeight(weights);
  const isTotalValid = total === 100;
  const canSave = isValidWeights(weights, hasAmenities) && !save.isPending;
  const totalHint = isTotalValid
    ? '5% 단위, 합계가 100%면 시작할 수 있어요'
    : total < 100
      ? `${100 - total}% 더 나눠 주세요`
      : `${total - 100}% 줄여 주세요`;

  const fix = fixStep(save.error);

  const handleSave = () => {
    if (!draft.workplace || !draft.buildingType) return;
    save.mutate({
      workplace: draft.workplace,
      buildingType: draft.buildingType,
      amenities: draft.amenities,
      preset: draft.preset,
      weights,
    });
  };

  return (
    <OnboardingScreen
      step={4}
      gap={26}
      title="무엇을 더 중요하게 볼까요?"
      description="추천 기준을 내 생활에 맞춰 조절해요."
      footer={
        <>
          {save.isError && (
            <p className={styles.error} role="alert">
              {save.error instanceof ApiError
                ? save.error.message
                : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'}
            </p>
          )}
          {fix && (
            <Link to={fix.path} className={styles.link}>
              {fix.label}
            </Link>
          )}
          {!isTotalValid && (
            <p className={styles.buttonHint}>합계를 100%로 맞춰 주세요</p>
          )}
          <button
            type="button"
            className={styles.primaryButton}
            disabled={!canSave}
            onClick={handleSave}
          >
            {save.isPending ? '저장하는 중…' : '이 기준으로 시작하기'}
          </button>
        </>
      }
    >
      <div className={styles.presets} role="tablist" aria-label="프리셋">
        {presetTabs.map(({ preset, label }) => (
          <button
            key={preset}
            type="button"
            role="tab"
            aria-selected={draft.preset === preset}
            className={styles.tab}
            onClick={() =>
              update({ preset, weights: presetWeights(preset, hasAmenities) })
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className={styles.sliders}>
        {items.map((item) => (
          <div key={item} className={styles.slider}>
            <div className={styles.sliderHead}>
              <label htmlFor={`weight-${item}`} className={styles.sliderLabel}>
                {ITEM_LABEL[item]}
              </label>
              <span className={styles.sliderValue}>{weights[item]}%</span>
            </div>
            <input
              id={`weight-${item}`}
              type="range"
              min={0}
              max={100}
              step={WEIGHT_STEP}
              value={weights[item]}
              className={styles.range}
              style={{ '--fill': `${weights[item]}%` } as CSSProperties}
              onChange={(e) =>
                update({
                  preset: 'CUSTOM',
                  weights: setWeight(weights, item, Number(e.target.value)),
                })
              }
            />
          </div>
        ))}

        {!hasAmenities && (
          <div className={styles.locked}>
            <LockIcon width={14} height={14} />
            <span className={styles.lockedLabel}>생활 시설 0%</span>
            <span className={styles.lockedText}>
              시설을 고르지 않아 빼고 계산해요
            </span>
          </div>
        )}

        {!hasAmenities && (
          <Link to={ONBOARDING_PATH.AMENITIES} className={styles.link}>
            시설 고르러 가기 ›
          </Link>
        )}
      </div>

      <p
        className={styles.total}
        data-invalid={!isTotalValid || undefined}
        aria-live="polite"
      >
        <strong>합계 {total}%</strong>
        <span>{totalHint}</span>
      </p>
    </OnboardingScreen>
  );
}
