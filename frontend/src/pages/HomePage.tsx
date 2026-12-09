import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router';
import { getMe } from '../api/auth.ts';
import {
  ArrowRightIcon,
  ChevronRightIcon,
  LogoMark,
  UserRoundIcon,
} from '../components/icons.tsx';
import InstallBanner from '../components/InstallBanner.tsx';
import emptyHouse from '../assets/empty-house.png';
import StatusScreen from '../components/StatusScreen.tsx';
import { CHECK_PATH } from './check/checkState.ts';
import { TERMS_AGREEMENT_PATH } from './policy/policyPaths.ts';
import styles from './Home.module.css';
import { SAVED_PATH, useSavedList } from './saved/savedList.ts';
import { SavedRows } from './saved/SavedRows.tsx';

const ONBOARDING_PATH = '/onboarding';
// 홈에는 최근에 저장한 집 몇 개만 보여 주고, 나머지는 "전체 보기"(H2)에서 본다
const RECENT_SAVED = 3;

// 첫 방문에 알려 줄 나의 기준 4가지 (A1에서 A4)
const CRITERIA_STEPS = [
  { title: '회사(학교) 위치', desc: '출퇴근 시간을 계산해요' },
  { title: '찾는 집 종류', desc: '같은 종류의 실거래와 비교해요' },
  { title: '가까우면 좋은 시설', desc: '1~3순위, 건너뛰어도 돼요' },
  { title: '중요도', desc: '가격, 출퇴근, 생활 중 무엇을 볼지' },
];

// H1 홈. GET /api/me의 hasCriteria로 첫 방문(나의 기준 없음)과 기준 있음을 나눈다
export default function HomePage() {
  const query = useQuery({ queryKey: ['me'], queryFn: getMe });
  const me = query.data;

  if (!me) {
    // 다시 시도하는 동안에는 뼈대를 보여 준다
    if (!query.isError || query.isFetching) return <HomeSkeleton />;
    return (
      <StatusScreen
        navTitle="여기살각"
        title={'내 정보를\n불러오지 못했어요'}
        subtitle="잠시 후 다시 시도해 주세요."
        primary={{ label: '다시 시도', onClick: () => void query.refetch() }}
      />
    );
  }
  // 첫 로그인이면 약관 동의부터 받는다 (로그인 콜백도 홈으로 온다)
  if (!me.termsAgreed) return <Navigate to={TERMS_AGREEMENT_PATH} replace />;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.wordmark}>
          <LogoMark className={styles.logo} />
          여기살각
        </h1>
        <Link to="/mypage" className={styles.myPage} aria-label="마이페이지">
          <UserRoundIcon width={22} height={22} />
        </Link>
      </header>
      {me.hasCriteria ? (
        <HomeWithCriteria nickname={me.nickname} />
      ) : (
        <FirstVisit nickname={me.nickname} />
      )}
    </div>
  );
}

// 내 정보를 받는 동안 보이는 홈 뼈대: 인사말, 집 확인하기 카드, 저장한 집 자리
function HomeSkeleton() {
  return (
    <div className={styles.screen} aria-busy="true">
      <header className={styles.header}>
        <h1 className={styles.wordmark}>
          <LogoMark className={styles.logo} />
          여기살각
        </h1>
      </header>
      <main className={styles.body}>
        <p className="sr-only" role="status">
          불러오는 중이에요
        </p>
        <span className={`skeleton ${styles.skeletonHello}`} />
        <span className={`skeleton ${styles.skeletonCta}`} />
        <div className={styles.skeletonRows}>
          {[0, 1, 2].map((row) => (
            <span key={row} className={`skeleton ${styles.skeletonRow}`} />
          ))}
        </div>
      </main>
    </div>
  );
}

function FirstVisit({ nickname }: { nickname: string }) {
  return (
    <>
      <main className={styles.body}>
        <div className={styles.greeting}>
          <h2 className={styles.hello}>반가워요, {nickname}님</h2>
          <p className={styles.desc}>
            먼저 나만의 기준을 만들어요.{'\n'}같은 집도 기준에 따라 판정이
            달라져요.
          </p>
        </div>
        <section className={styles.steps} aria-labelledby="steps-title">
          <div className={styles.stepsHeader}>
            <h3 id="steps-title" className={styles.stepsTitle}>
              4가지만 알려 주세요
            </h3>
            <span className={styles.stepsTime}>1분이면 끝나요</span>
          </div>
          <ol className={styles.stepList}>
            {CRITERIA_STEPS.map((step, index) => (
              <li key={step.title} className={styles.step}>
                <span className={styles.stepNo} aria-hidden="true">
                  {index + 1}
                </span>
                <span className={styles.stepText}>
                  <span className={styles.stepTitle}>{step.title}</span>
                  <span className={styles.stepDesc}>{step.desc}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <footer className={styles.footer}>
        <Link to={ONBOARDING_PATH} className={styles.primary}>
          나의 기준 만들기
        </Link>
      </footer>
    </>
  );
}

function HomeWithCriteria({ nickname }: { nickname: string }) {
  return (
    <>
      <main className={styles.body}>
        <h2 className={styles.hello}>
          {nickname}님,{'\n'}오늘 볼 집이 있나요?
        </h2>
        <Link to={CHECK_PATH.INPUT} className={styles.cta}>
          <span className={styles.ctaDesc}>
            내 기준으로 이 집의 입지 점수를 매겨요
          </span>
          <span className={styles.ctaRow}>
            <span className={styles.ctaTitle}>집 확인하기</span>
            <span className={styles.ctaArrow} aria-hidden="true">
              <ArrowRightIcon width={20} height={20} />
            </span>
          </span>
        </Link>
        <RecentSaved />
      </main>
      <InstallBanner />
    </>
  );
}

// 저장한 집 최근 몇 개. 점수와 판정은 저장하지 않아 조건만 보여 준다 (H2와 같은 행)
function RecentSaved() {
  const { query, items, total } = useSavedList();
  return (
    <section className={styles.saved} aria-labelledby="saved-title">
      <div className={styles.savedHeader}>
        <div className={styles.savedTitleRow}>
          <h3 id="saved-title" className={styles.savedTitle}>
            저장한 집
          </h3>
          {total > 0 && <span className={styles.savedCount}>{total}</span>}
        </div>
        {items.length > 0 && (
          <Link to={SAVED_PATH} className={styles.allLink}>
            전체 보기
            <ChevronRightIcon width={14} height={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {query.isPending ? (
        <div className={styles.skeletonRows} role="status">
          <span className="sr-only">불러오는 중이에요</span>
          {[0, 1, 2].map((row) => (
            <span key={row} className={`skeleton ${styles.skeletonRow}`} />
          ))}
        </div>
      ) : query.isError ? (
        <div className={styles.savedNote} role="alert">
          <p>저장한 집을 불러오지 못했어요.</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => void query.refetch()}
          >
            다시 시도
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className={styles.savedEmpty}>
          <div className={styles.savedEmptyFigure} aria-hidden="true">
            <span className={styles.savedEmptyShadow} />
            <img
              src={emptyHouse}
              alt=""
              className={styles.savedEmptyArt}
              width={128}
              height={128}
            />
          </div>
          <p className={styles.savedEmptyTitle}>아직 저장한 집이 없어요</p>
          <p className={styles.savedEmptyText}>
            집을 확인하고 결과를 저장하면{'\n'}여기서 다시 볼 수 있어요.
          </p>
        </div>
      ) : (
        <SavedRows items={items.slice(0, RECENT_SAVED)} />
      )}
    </section>
  );
}
