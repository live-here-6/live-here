import type { CSSProperties } from 'react';
import { Link, Navigate } from 'react-router';
import { ApiError } from '../../api/client.ts';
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
  useOnboarding,
  useSaveCriteria,
  type StepPaths,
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

// 저장 입력 오류(400 INVALID_INPUT)의 필드 경로를 고칠 수 있는 앞 단계로 잇는다.
// weights 오류는 이 화면에서 고친다
function fixStep(
  error: unknown,
  paths: StepPaths,
): { path: string; label: string } | null {
  if (!(error instanceof ApiError)) return null;
  const fields = error.errors.map((e) => e.field);
  if (fields.some((f) => f.startsWith('workplace')))
    return {
      path: paths.WORKPLACE,
      label: '회사 위치 다시 고르기 ›',
    };
  if (fields.includes('amenities'))
    return { path: paths.AMENITIES, label: '시설 다시 고르기 ›' };
  return null;
}

// A4 중요도 설정 (+ A4S 시설 건너뜀)
export default function WeightsPage() {
  const { draft, update, edit, paths } = useOnboarding();
  const { save, saveDraft } = useSaveCriteria();

  const missing = firstMissingStep(draft, paths);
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
    ? '중요도는 5%씩 조절할 수 있어요.\n합계가 100%로 맞춰졌어요.'
    : total < 100
      ? `${100 - total}% 더 나눠 주세요`
      : `${total - 100}% 줄여 주세요`;

  const fix = fixStep(save.error, paths);

  return (
    <OnboardingScreen
      step={4}
      gap={26}
      title="무엇을 더 중요하게 볼까요?"
      description={
        edit
          ? '바꾼 기준은 새로 확인하는 집에 적용돼요.\n저장한 집은 저장 당시 기준으로 다시 확인해요.'
          : '추천 기준을 내 생활에 맞춰 조절해요.'
      }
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
            <Link to={fix.path} replace className={styles.link}>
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
            onClick={() => saveDraft()}
          >
            {save.isPending
              ? '저장하는 중…'
              : edit
                ? '저장'
                : '이 기준으로 시작하기'}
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
          <Link to={paths.AMENITIES} replace className={styles.link}>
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
