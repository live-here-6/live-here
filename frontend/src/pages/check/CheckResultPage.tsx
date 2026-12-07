import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router';
import { getCriteria, workplaceName } from '../../api/criteria.ts';
import { evaluateHouse, scoredAmenities } from '../../api/evaluation.ts';
import type { ItemScores, Weights } from '../../constants/score.ts';
import { commuteLine } from '../../utils/result.ts';
import { CHECK_PATH, draftToRequest, useCheck } from './checkState.ts';
import NearbyPrices from './NearbyPrices.tsx';
import ResultNav from './ResultNav.tsx';
import ResultReport from './ResultReport.tsx';
import styles from './Result.module.css';
import { useBack } from '../../hooks/useBack.ts';
import { leaveGuard } from '../../hooks/useBackGuard.ts';

// 홈(H1). 결과 화면의 "나가기"가 가는 곳 (PRD 9.2)
const HOME_PATH = '/';

// C1 주변 가격은 결과 화면 주소에 ?view=nearby를 붙여 연다.
// 같은 화면 안에서 바꾸므로 받은 평가와 바꾼 중요도가 그대로 남고, 브라우저 뒤로 가기로 결과에 돌아온다
const VIEW_PARAM = 'view';
const NEARBY_VIEW = 'nearby';

// B2 살펴보는 중 → B3 확인 결과 (B3A, B3R, B3N, E2 포함), 실패하면 E3 연결 오류.
// 총평가 API 한 번으로 가격, 출퇴근, 생활 시설을 받아 결과를 보여 준다 (FR-ST-01).
// 입력값을 바꿔 다시 확인할 때만 API를 다시 부른다. 중요도는 이 화면에서 다시 계산만 한다
export default function CheckResultPage() {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { draft } = useCheck();
  const check = draftToRequest(draft);

  const criteria = useQuery({ queryKey: ['criteria'], queryFn: getCriteria });
  const hasAmenities = (criteria.data?.amenities.length ?? 0) > 0;

  // 서버가 나의 기준으로 평가하므로 기준이 바뀌면 다시 부른다
  const evaluation = useQuery({
    queryKey: ['evaluation', check, criteria.data],
    queryFn: () => evaluateHouse(check!),
    enabled: check !== null && !!criteria.data,
  });

  // 중요도는 이 결과에만 적용한다 (B3W). 나의 기준은 바꾸지 않는다
  const [weights, setWeights] = useState<Weights | null>(null);

  const backToInput = useBack(CHECK_PATH.INPUT);
  if (!check) return <Navigate to={CHECK_PATH.INPUT} replace />;
  if (criteria.isSuccess && criteria.data === null) {
    return <Navigate to="/onboarding" replace />;
  }

  // 다시 시도하는 동안에는 B2를 보여 준다
  const failed = [criteria, evaluation].some(
    (query) => query.isError && !query.isFetching,
  );
  if (failed) {
    return (
      <ConnectionError
        onBack={backToInput}
        onRetry={() => {
          for (const query of [criteria, evaluation]) {
            if (query.isError) void query.refetch();
          }
        }}
      />
    );
  }

  if (!criteria.data || !evaluation.data) {
    return (
      <Checking
        workplace={
          criteria.data ? workplaceName(criteria.data.workplace) : '회사'
        }
        hasAmenities={hasAmenities}
        onBack={backToInput}
      />
    );
  }

  const { price, commute, amenity } = evaluation.data;
  const amenities = scoredAmenities(amenity);
  const scores: ItemScores = {
    price: price.priceScore,
    commute: commute.commuteScore,
    amenity: amenities?.amenityScore ?? null,
  };
  const { totalScore, displayScore, verdict } = evaluation.data;

  const nearby = searchParams.get(VIEW_PARAM) === NEARBY_VIEW;

  // 주변 가격을 여는 동안 결과 화면은 숨기기만 한다. 저장 상태와 스크롤 위치가 그대로 남는다
  return (
    <>
      <div hidden={nearby}>
        <ResultReport
          hidden={nearby}
          check={check}
          criteria={criteria.data}
          price={price}
          commute={commute}
          amenities={amenities}
          // 시설을 골랐는데 찾지 못함 (카카오 조회 제한)
          amenityFailed={hasAmenities && !amenities}
          scores={scores}
          // 중요도를 바꾸기 전에는 서버가 계산한 총점과 판정을 쓴다
          serverResult={
            totalScore !== null && displayScore !== null && verdict !== null
              ? { totalScore, displayScore, verdict }
              : null
          }
          customWeights={weights !== null}
          weights={weights ?? evaluation.data.weights}
          onChangeWeights={setWeights}
          onBack={backToInput}
          onExit={() => navigate(HOME_PATH, leaveGuard(routerLocation))}
          onOpenNearby={() => setSearchParams({ [VIEW_PARAM]: NEARBY_VIEW })}
          onOpenNeighborhoods={() => navigate(CHECK_PATH.NEIGHBORHOODS)}
        />
      </div>
      {nearby && (
        <NearbyPrices
          check={check}
          price={price}
          places={amenities?.items}
          commuteLine={commuteLine(
            workplaceName(criteria.data.workplace),
            commute.totalMinutes,
          )}
          onBack={() => {
            // 주변 가격 주소로 바로 들어왔으면 결과 화면으로 바꾼다
            if (routerLocation.key !== 'default') navigate(-1);
            else setSearchParams({}, { replace: true });
          }}
        />
      )}
    </>
  );
}

// B2 살펴보는 중
function Checking({
  workplace,
  hasAmenities,
  onBack,
}: {
  workplace: string;
  hasAmenities: boolean;
  onBack: () => void;
}) {
  const steps = [
    '주변 임대차 거래 비교',
    `${workplace}까지 대중교통 경로`,
    ...(hasAmenities ? ['우선순위 시설 찾기'] : []),
  ];
  return (
    <div className={styles.screen}>
      <ResultNav title="살펴보는 중" onBack={onBack} />
      <main className={styles.message} aria-busy="true">
        <div className={styles.heading}>
          <h1 className={styles.title}>집의 조건을 살펴보고 있어요</h1>
          <p className={styles.subtitle} role="status">
            비슷한 거래와 출근 경로를 살펴볼게요.
          </p>
        </div>
        <ol className={styles.steps}>
          {steps.map((step, index) => (
            <li key={step} className={styles.step}>
              <span className={styles.stepNo}>
                {String(index + 1).padStart(2, '0')}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <p className={styles.note}>
          입력한 조건은 그대로 보관하고 있어요.{'\n'}뒤로 가면 확인을 멈추고
          입력 화면으로 돌아가요.
        </p>
      </main>
    </div>
  );
}

// E3 연결 오류: 입력값은 그대로 두고, 임의의 점수나 판정을 만들지 않는다 (FR-ST-07)
function ConnectionError({
  onBack,
  onRetry,
}: {
  onBack: () => void;
  onRetry: () => void;
}) {
  return (
    <div className={styles.screen}>
      <ResultNav title="연결 오류" onBack={onBack} />
      <main className={styles.message}>
        <div className={styles.heading}>
          <h1 className={styles.title}>잠시 연결이{'\n'}불안정해요</h1>
          <p className={styles.subtitle} role="alert">
            집 평가 정보를 받아 오지 못했어요.
          </p>
        </div>
        <p className={styles.infoBox}>
          입력한 값은 그대로 보관했어요.{'\n'}실패한 경우 임의의 점수나 판정을
          만들지 않아요.
        </p>
      </main>
      <footer className={styles.footer}>
        <button type="button" className={styles.secondary} onClick={onBack}>
          입력 수정하기
        </button>
        <button type="button" className={styles.primary} onClick={onRetry}>
          다시 시도
        </button>
      </footer>
    </div>
  );
}
