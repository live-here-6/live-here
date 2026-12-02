import { useMutation } from '@tanstack/react-query';
import type { CSSProperties } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { ApiError } from '../../api/client.ts';
import { saveCriteria } from '../../api/criteria.ts';
import { LockIcon } from '../../components/icons.tsx';
import type { Preset, ScoreItem } from '../../constants/score.ts';
import {
  activeItems,
  adjustWeights,
  isValidWeights,
  presetWeights,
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

// 기준을 저장한 뒤 갈 곳. PRD 9.2는 B1(집 확인하기)이지만 아직 화면이 없어 홈으로 보낸다
const AFTER_SAVE_PATH = '/';

// A4 중요도 설정 (+ A4S 시설 건너뜀)
export default function WeightsPage() {
  const navigate = useNavigate();
  const { draft, update } = useOnboarding();
  const save = useMutation({
    mutationFn: saveCriteria,
    onSuccess: () => navigate(AFTER_SAVE_PATH, { replace: true }),
  });

  const missing = firstMissingStep(draft);
  if (missing) return <Navigate to={missing} replace />;

  const hasAmenities = draft.amenities.length > 0;
  const items = activeItems(hasAmenities);
  const { weights } = draft;
  const total = weights.price + weights.commute + weights.amenity;
  const canSave = isValidWeights(weights, hasAmenities) && !save.isPending;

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
        {PRESET_TABS.map(({ preset, label }) => (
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
                  weights: adjustWeights(
                    weights,
                    item,
                    Number(e.target.value),
                    hasAmenities,
                  ),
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

      <p className={styles.total}>
        <strong>합계 {total}%</strong>
        <span>
          {hasAmenities
            ? '5% 단위, 나머지 비율 자동 조정'
            : '5% 단위, 가격과 출퇴근끼리 자동 조정'}
        </span>
      </p>
    </OnboardingScreen>
  );
}
