import { useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { Navigate, useNavigate } from 'react-router';
import {
  AMENITY_LABEL,
  AMENITY_NOTE,
  AMENITY_RANK_WEIGHTS,
  AMENITY_TYPES,
  MAX_AMENITIES,
  type AmenityType,
} from '../../constants/amenity.ts';
import { toggleAmenity } from '../../utils/amenity.ts';
import { presetWeights } from '../../utils/weights.ts';
import { hideToast, showToast } from '../../hooks/useToast.ts';
import CountUpScore from '../../components/CountUpScore.tsx';
import styles from './Onboarding.module.css';
import { useOnboarding, type OnboardingDraft } from './onboardingState.ts';
import OnboardingScreen, { SaveExitButton } from './OnboardingScreen.tsx';

// A3 시설 우선순위
export default function AmenitiesPage() {
  const navigate = useNavigate();
  const { draft, update, edit, paths } = useOnboarding();

  const [shaking, setShaking] = useState<AmenityType | null>(null);
  // 띄운 "최대 3개" 토스트. 시설을 빼면 바로 내린다
  const fullToast = useRef<number | null>(null);

  if (!draft.workplace) return <Navigate to={paths.WORKPLACE} replace />;
  if (!draft.buildingType) return <Navigate to={paths.BUILDING_TYPE} replace />;

  const selected = draft.amenities;
  const rankWeights = AMENITY_RANK_WEIGHTS[selected.length] ?? [];
  const isFull = selected.length >= MAX_AMENITIES;

  // 시설이 있다가 없어지거나 없다가 생기면 비중을 지금 프리셋으로 다시 맞춘다.
  // 칩을 누를 때도 맞춰야 모두 해제하고 이전 단계에서 저장해도 서버 검증에 걸리지 않는다
  const patchFor = (amenities: AmenityType[]): Partial<OnboardingDraft> => {
    const hasAmenities = amenities.length > 0;
    // 시설 선택 여부는 고른 시설로 본다. 생활 비중 0%는 시설이 있어도 직접 고를 수 있다
    const hadAmenities = draft.amenities.length > 0;
    // 시설 없이 생활 비중이 남아 있으면(처음 기준 만들기 기본값 등) 함께 맞춘다
    const needsReset =
      hasAmenities !== hadAmenities ||
      (!hasAmenities && draft.weights.amenity > 0);
    // 직접 조정했거나, 시설을 건너뛰는데 생활형이었으면(시설 없이는 고를 수 없음) 균형형으로
    const preset =
      draft.preset === 'CUSTOM' || (!hasAmenities && draft.preset === 'LIFE')
        ? 'BALANCED'
        : draft.preset;
    return {
      amenities,
      ...(needsReset && {
        preset,
        weights: presetWeights(preset, hasAmenities),
      }),
    };
  };
  // 고르거나 뺄 때 카드가 옅어지며 빠지고 남은 카드가 빈자리로 미끄러진다 (View Transitions).
  // 지원하지 않는 브라우저나 동작 줄이기 설정에서는 바로 바꾼다
  const toggle = (type: AmenityType) => {
    const apply = () => update(patchFor(toggleAmenity(selected, type)));
    if (
      !document.startViewTransition ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      apply();
      return;
    }
    document.startViewTransition(() => flushSync(apply));
  };
  const finish = (amenities: AmenityType[]) => {
    update({ ...patchFor(amenities), amenitiesDone: true });
    navigate(paths.WEIGHTS, { replace: true });
  };

  return (
    <OnboardingScreen
      step={3}
      gap={18}
      title="집 근처에 꼭 필요한 곳은?"
      description="중요한 순서대로 최대 3개를 골라 주세요."
      footer={
        <>
          <button
            type="button"
            className={styles.textButton}
            onClick={() => finish([])}
          >
            건너뛰기 (생활 시설 없이 평가)
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={selected.length === 0}
            data-ready={selected.length > 0 || undefined}
            onClick={() => finish(selected)}
          >
            선택 완료
          </button>
          {edit && (
            <SaveExitButton
              patch={{ ...patchFor(selected), amenitiesDone: true }}
            />
          )}
        </>
      }
    >
      <div className={styles.chips}>
        {AMENITY_TYPES.map((type, index) => {
          const rank = selected.indexOf(type) + 1;
          const isSelected = rank > 0;
          return (
            <button
              key={type}
              type="button"
              className={styles.chip}
              // 화면에 들어오면 위 줄부터 차례로 올라온다
              style={{ '--row': Math.floor(index / 3) } as CSSProperties}
              aria-pressed={isSelected}
              aria-disabled={!isSelected && isFull}
              data-shake={shaking === type || undefined}
              onAnimationEnd={() => setShaking(null)}
              onClick={() => {
                // 3개를 다 고른 뒤 다른 칩을 누르면 칩을 흔들고 이유를 알려 준다
                if (!isSelected && isFull) {
                  setShaking(type);
                  fullToast.current = showToast(
                    `최대 ${MAX_AMENITIES}개까지 고를 수 있어요.\n고른 시설을 눌러 빼고 다시 골라 주세요.`,
                    'alert',
                  );
                  return;
                }
                // "최대 3개" 토스트가 떠 있는 채로 시설을 빼면 방금 뺀 동작에 뜬 것처럼 보여서 바로 내린다
                if (isSelected && fullToast.current !== null)
                  hideToast(fullToast.current);
                toggle(type);
              }}
            >
              {isSelected && (
                // 순위가 바뀌어도 다시 튀어나오도록 key에 순위를 넣는다
                <span key={rank} className={styles.chipRank}>
                  {rank}
                </span>
              )}
              {AMENITY_LABEL[type]}
            </button>
          );
        })}
      </div>

      {selected.length > 0 && (
        <>
          <p className={styles.countHint}>
            {selected.length}개 선택, 선택한 순서가 우선순위예요
          </p>
          <ol className={styles.priorities}>
            {selected.map((type, index) => (
              <li
                key={type}
                className={styles.priority}
                style={{ viewTransitionName: `amenity-${type}` }}
              >
                <span className={styles.rank}>{index + 1}</span>
                <span className={styles.priorityTexts}>
                  {/* 포함 범위는 이름 옆에 붙여 카드가 두 줄을 넘지 않게 한다 */}
                  <span className={styles.priorityTitle}>
                    <span className={styles.priorityName}>
                      {AMENITY_LABEL[type]}
                    </span>
                    {AMENITY_NOTE[type] && (
                      <span className={styles.priorityNote}>
                        {AMENITY_NOTE[type]}
                      </span>
                    )}
                  </span>
                  <span className={styles.priorityDetail}>
                    도보 10분 이내면 충족, 반영{' '}
                    <CountUpScore value={rankWeights[index]} fromZero={false} />
                    %
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </OnboardingScreen>
  );
}
