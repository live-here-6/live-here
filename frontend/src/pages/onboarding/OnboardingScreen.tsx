import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useBack } from '../../hooks/useBack.ts';
import { ChevronLeftIcon } from '../../components/icons.tsx';
import styles from './Onboarding.module.css';
import {
  MYPAGE_PATH,
  useOnboarding,
  useSaveCriteria,
  type OnboardingDraft,
} from './onboardingState.ts';

const TOTAL_STEPS = 4;

interface Props {
  step: number;
  title: string;
  description: string;
  // 본문 블록 사이 간격 (시안: A1 22, A2 20, A3 18, A4 26)
  gap: number;
  children: ReactNode;
  footer: ReactNode;
}

// A1~A4 공통 틀: 상단 바(‹, 나의 기준, n / 4, 진행 막대), 제목, 본문, 하단 버튼
export default function OnboardingScreen({
  step,
  title,
  description,
  gap,
  children,
  footer,
}: Props) {
  const { edit, paths } = useOnboarding();
  const navigate = useNavigate();
  // 주소로 바로 들어왔으면 앞 단계(1단계면 홈이나 마이페이지)를 연다
  const previous = [
    edit ? MYPAGE_PATH : '/',
    paths.WORKPLACE,
    paths.BUILDING_TYPE,
    paths.AMENITIES,
  ][step - 1];
  const back = useBack(previous);
  // 단계끼리는 기록 한 칸을 바꿔 가며 움직인다. 그래야 끝낸 뒤 뒤로 가기로 지난 단계가 다시 열리지 않는다 (#160, #165).
  // 1단계 ‹는 들어온 화면(홈, 마이페이지, 더 나은 동네)으로 한 칸 뒤로 간다
  const onBack =
    step === 1 ? back : () => navigate(previous, { replace: true });

  return (
    <div className={styles.screen}>
      <header className={styles.nav}>
        <button
          type="button"
          className={styles.back}
          onClick={onBack}
          aria-label="뒤로 가기"
        >
          <ChevronLeftIcon width={22} height={22} />
        </button>
        <span className={styles.navTitle}>
          {edit ? '나의 기준 수정' : '나의 기준'}
        </span>
        <span className={styles.stepCount}>
          {step} / {TOTAL_STEPS}
        </span>
        <div
          className={styles.progress}
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={TOTAL_STEPS}
          aria-valuenow={step}
        >
          <div
            className={styles.progressFill}
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </header>

      <main className={styles.body} style={{ gap }}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.description}>{description}</p>
        </div>
        {children}
      </main>

      <footer className={styles.footer}>{footer}</footer>
    </div>
  );
}

// 수정 화면(M1E1~M1E3)에서 남은 단계를 건너뛰고 지금까지 바꾼 기준을 저장한다
export function SaveExitButton({
  patch,
  disabled,
}: {
  // 아직 draft에 넣지 않은 이 화면의 입력
  patch?: Partial<OnboardingDraft>;
  disabled?: boolean;
}) {
  const { save, saveDraft } = useSaveCriteria();
  return (
    <>
      {save.isError && (
        <p className={styles.error} role="alert">
          저장하지 못했어요. 잠시 후 다시 시도해 주세요.
        </p>
      )}
      <button
        type="button"
        className={styles.textButton}
        disabled={disabled || save.isPending}
        onClick={() => saveDraft(patch)}
      >
        {save.isPending ? '저장하는 중…' : '저장하고 나가기'}
      </button>
    </>
  );
}
