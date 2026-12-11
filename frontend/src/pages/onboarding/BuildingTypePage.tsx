import { Navigate, useNavigate } from 'react-router';
import {
  BUILDING_TYPE_DESCRIPTION,
  BUILDING_TYPE_LABEL,
  BUILDING_TYPES,
} from '../../constants/building.ts';
import styles from './Onboarding.module.css';
import { useOnboarding } from './onboardingState.ts';
import OnboardingScreen, { SaveExitButton } from './OnboardingScreen.tsx';

// A2 집 종류
export default function BuildingTypePage() {
  const navigate = useNavigate();
  const { draft, update, edit, paths } = useOnboarding();

  if (!draft.workplace) return <Navigate to={paths.WORKPLACE} replace />;

  const selected = draft.buildingType;

  return (
    <OnboardingScreen
      step={2}
      gap={20}
      title="어떤 집을 찾고 있나요?"
      description="비슷한 집끼리 가격을 비교할게요."
      footer={
        <>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={!selected}
            onClick={() => navigate(paths.AMENITIES, { replace: true })}
          >
            다음
          </button>
          {edit && <SaveExitButton />}
        </>
      }
    >
      <div className={styles.field}>
        <span className={styles.fieldLabel} id="building-type-label">
          주거 형태
        </span>
        <div
          className={styles.segments}
          role="radiogroup"
          aria-labelledby="building-type-label"
        >
          {BUILDING_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={selected === type}
              className={styles.segment}
              onClick={() => update({ buildingType: type })}
            >
              {BUILDING_TYPE_LABEL[type]}
            </button>
          ))}
        </div>
      </div>

      <hr className={styles.divider} />

      {selected && (
        <section className={styles.typeDetail}>
          <h2 className={styles.typeTitle}>{BUILDING_TYPE_LABEL[selected]}</h2>
          <p className={styles.typeText}>
            {BUILDING_TYPE_DESCRIPTION[selected]}
          </p>
          <p className={styles.note}>
            보고 있는 집을 확인할 때 다시 고를 수 있어요.
          </p>
        </section>
      )}
    </OnboardingScreen>
  );
}
