import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { getCriteria, workplaceName } from '../../api/criteria.ts';
import {
  getAmenities,
  getCommute,
  getPriceEvaluation,
} from '../../api/evaluation.ts';
import type { ItemScores, Weights } from '../../constants/score.ts';
import { CHECK_PATH, draftToRequest, useCheck } from './checkState.ts';
import ResultNav from './ResultNav.tsx';
import ResultReport from './ResultReport.tsx';
import styles from './Result.module.css';

// 홈(H1). 결과 화면의 "나가기"가 가는 곳 (PRD 9.2)
const HOME_PATH = '/';

type FailedItem = 'price' | 'commute' | 'amenity';

const FAILED_MESSAGE: Record<FailedItem, string> = {
  price: '가격 비교 정보를 받아 오지 못했어요.',
  commute: '출퇴근 경로 정보를 받아 오지 못했어요.',
  amenity: '생활 시설 정보를 받아 오지 못했어요.',
};

// B2 살펴보는 중 → B3 확인 결과 (B3A, B3R, B3N, E2 포함), 실패하면 E3 연결 오류.
// 가격, 출퇴근, 생활 시설 API를 동시에 부르고, 셋 다 받으면 결과를 보여 준다 (FR-ST-01)
export default function CheckResultPage() {
  const navigate = useNavigate();
  const { draft } = useCheck();
  const check = draftToRequest(draft);

  const criteria = useQuery({ queryKey: ['criteria'], queryFn: getCriteria });
  const amenityTypes = criteria.data?.amenities ?? [];
  const hasAmenities = amenityTypes.length > 0;

  const price = useQuery({
    queryKey: ['rent-comparison', check],
    queryFn: () => getPriceEvaluation(check!),
    enabled: check !== null,
  });
  const commute = useQuery({
    queryKey: ['commute', check?.lat, check?.lng],
    queryFn: () => getCommute(check!.lat, check!.lng),
    enabled: check !== null,
  });
  const amenities = useQuery({
    queryKey: ['amenities', check?.lat, check?.lng, amenityTypes],
    queryFn: () => getAmenities(check!.lat, check!.lng, amenityTypes),
    enabled: check !== null && hasAmenities,
  });

  // 중요도는 이 결과에만 적용한다 (B3W). 나의 기준은 바꾸지 않는다
  const [weights, setWeights] = useState<Weights | null>(null);

  if (!check) return <Navigate to={CHECK_PATH.INPUT} replace />;
  if (criteria.isSuccess && criteria.data === null) {
    return <Navigate to="/onboarding" replace />;
  }

  const backToInput = () => navigate(CHECK_PATH.INPUT);

  const failed: FailedItem | undefined = (
    [
      ['price', price],
      ['commute', commute],
      ['amenity', amenities],
    ] as const
  )
    // 다시 시도하는 동안에는 B2를 보여 준다
    .find(([, query]) => query.isError && !query.isFetching)?.[0];
  if ((criteria.isError && !criteria.isFetching) || failed) {
    return (
      <ConnectionError
        message={FAILED_MESSAGE[failed ?? 'price']}
        onBack={backToInput}
        onRetry={() => {
          for (const query of [criteria, price, commute, amenities]) {
            if (query.isError) void query.refetch();
          }
        }}
      />
    );
  }

  if (
    !criteria.data ||
    !price.data ||
    !commute.data ||
    (hasAmenities && !amenities.data)
  ) {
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

  const scores: ItemScores = {
    price: price.data.priceScore,
    commute: commute.data.commuteScore,
    amenity: hasAmenities ? (amenities.data?.amenityScore ?? null) : null,
  };

  return (
    <ResultReport
      check={check}
      criteria={criteria.data}
      price={price.data}
      commute={commute.data}
      amenities={hasAmenities ? (amenities.data ?? null) : null}
      scores={scores}
      weights={weights ?? criteria.data.weights}
      onChangeWeights={setWeights}
      onBack={backToInput}
      onExit={() => navigate(HOME_PATH)}
    />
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
  message,
  onBack,
  onRetry,
}: {
  message: string;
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
            {message}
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
