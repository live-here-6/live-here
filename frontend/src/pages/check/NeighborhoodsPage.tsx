import type { ComponentProps } from 'react';
import { useConfirmHome } from '../../hooks/useConfirmHome.tsx';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { quotaLimit } from '../../api/client.ts';
import { Navigate, useNavigate } from 'react-router';
import { getCriteria } from '../../api/criteria.ts';
import { evaluateHouse, itemScores } from '../../api/evaluation.ts';
import { calculateScore } from '../../utils/score.ts';
import {
  recommendNeighborhoods,
  type NeighborhoodCandidate,
  type NeighborhoodRecommendation,
} from '../../api/neighborhood.ts';
import { CRITERIA_EDIT_PATH } from '../onboarding/onboardingState.ts';
import { priceHint } from '../../utils/neighborhood.ts';
import { formatRadius, manwon } from '../../utils/result.ts';
import { CHECK_PATH, draftToRequest, useCheck } from './checkState.ts';
import styles from './Result.module.css';
import n from './Neighborhood.module.css';
import ResultNav from './ResultNav.tsx';
import { EstimateInfo } from './ResultSheets.tsx';
import { InfoIcon } from '../../components/icons.tsx';
import { useBack } from '../../hooks/useBack.ts';

// 추천 조건 (PRD FR-RC-04). 서버와 같은 값이어야 한다
const MIN_SCORE_GAIN = 10;

// C3L 비교 중 → C3 더 나은 동네 / C3N 추천 없음, 실패하면 E3 연결 오류.
// 버튼을 눌렀을 때만 계산한다 (PRD 15장). 같은 입력이면 5분 동안 다시 부르지 않아 C4에서 돌아와도 그대로다
export default function NeighborhoodsPage() {
  const navigate = useNavigate();
  const { draft, restartInput } = useCheck();
  const check = draftToRequest(draft);
  const criteria = useQuery({ queryKey: ['criteria'], queryFn: getCriteria });
  // 지금 집 점수는 결과 화면(B3)과 같아야 한다 (#157 U-05). 결과 화면과 같은 키라 보통 다시 부르지 않는다
  const evaluation = useQuery({
    queryKey: ['evaluation', check, criteria.data],
    queryFn: () => evaluateHouse(check!),
    enabled: check !== null && !!criteria.data,
    // 결과 화면과 같이, 하루 확인 횟수를 쓰지 않도록 같은 입력이면 다시 부르지 않는다
    staleTime: Infinity,
  });
  // 결과 화면에서 중요도를 바꿨으면 그 중요도로 다시 계산한 점수가 화면 점수다 (ResultReport와 같은 계산)
  const weights = draft.weights ?? null;
  const resultScore = !evaluation.data
    ? null
    : weights
      ? (calculateScore(itemScores(evaluation.data), weights)?.displayScore ??
        null)
      : evaluation.data.displayScore;
  const recommendation = useQuery({
    queryKey: ['neighborhoods', check, criteria.data, resultScore, weights],
    queryFn: () => recommendNeighborhoods(check!, resultScore, weights),
    enabled: check !== null && !!criteria.data && !!evaluation.data,
  });

  const backToResult = useBack(CHECK_PATH.RESULT);
  if (!check) return <Navigate to={CHECK_PATH.INPUT} replace />;
  // 기준이 없으면 추천을 부를 수 없다 (결과 화면과 같이 기준 만들기로 보낸다)
  if (criteria.isSuccess && criteria.data === null) {
    return <Navigate to="/onboarding" replace />;
  }

  // 기준 조회가 실패하면 추천 조회가 시작되지 않으므로 둘 다 본다
  const criteriaFailed = criteria.isError && !criteria.isFetching;
  const failedQuery = [criteria, evaluation, recommendation].find(
    (query) => query.isError && !query.isFetching,
  );
  if (failedQuery) {
    const limit = quotaLimit(failedQuery.error);
    return (
      <div className={styles.screen}>
        <NeighborhoodNav
          title={limit ? '확인 횟수 초과' : '연결 오류'}
          onBack={backToResult}
          backLabel="확인 결과로 돌아가기"
        />
        <main className={styles.message}>
          <div className={styles.heading}>
            <h1 className={styles.title}>
              {limit === 'daily'
                ? '오늘은 확인 횟수를 다 썼어요'
                : limit === 'minute'
                  ? '잠시 후 다시 시도해 주세요'
                  : '정보를 불러오지 못했어요'}
            </h1>
            <p className={styles.subtitle} role="alert">
              {limit === 'daily'
                ? '집 확인은 하루에 할 수 있는 횟수가 정해져 있어요.\n내일 0시가 지나면 다시 확인할 수 있어요.'
                : limit === 'minute'
                  ? '짧은 시간에 확인을 많이 했어요.\n1분 뒤에 다시 시도해 주세요.'
                  : criteriaFailed
                    ? '내 기준을 불러오지 못했어요.'
                    : '주변 동네를 비교하지 못했어요.'}
            </p>
          </div>
        </main>
        <footer className={styles.footer}>
          {limit === 'daily' ? (
            <button
              type="button"
              className={styles.primary}
              onClick={backToResult}
            >
              확인 결과로 돌아가기
            </button>
          ) : (
            <button
              type="button"
              className={styles.primary}
              onClick={() => void failedQuery.refetch()}
            >
              다시 시도
            </button>
          )}
        </footer>
      </div>
    );
  }

  if (!recommendation.data) return <Comparing onBack={backToResult} />;

  const data = recommendation.data;
  return data.candidates.length > 0 ? (
    <Recommended
      data={data}
      dongName={check.dongName}
      onBack={backToResult}
      onOpen={(candidate) =>
        navigate(
          `${CHECK_PATH.NEIGHBORHOODS}/${candidate.bjdCode}?${new URLSearchParams(
            { sgg: candidate.sggName, dong: candidate.dongName },
          )}`,
          // C4 가격 칸은 이 카드의 가격 비교를 그대로 쓴다 (12/7)
          { state: { candidate } },
        )
      }
    />
  ) : (
    <NoBetter
      data={data}
      dongName={check.dongName}
      onBack={backToResult}
      // B1을 그냥 쌓으면 그 B1이 맨 처음 B1로 적혀 나가기가 홈이 아니라 여기로 돌아온다.
      // C4처럼 단계를 하나 쌓아 B1을 연다. 입력은 그대로 두고, 뒤로 가면 지금 입력을 되살린다
      onOtherHouse={() => restartInput({})}
      onCriteria={() => navigate(CRITERIA_EDIT_PATH.WORKPLACE)}
    />
  );
}

// C3L 동네 비교 중 (시간 약속 문구는 쓰지 않는다)
function Comparing({ onBack }: { onBack: () => void }) {
  const steps = [
    '반경 3km 안 동네 찾기',
    '동네마다 가격, 출퇴근, 시설 점수 계산',
    `지금보다 ${MIN_SCORE_GAIN}점 이상 높은 곳 고르기`,
  ];
  return (
    <div className={styles.screen}>
      <ResultNav
        title="동네 비교 중"
        onBack={onBack}
        backLabel="확인 결과로 돌아가기"
      />
      <main className={styles.message} aria-busy="true">
        <div className={styles.heading}>
          <h1 className={styles.title}>주변 동네를 비교하고 있어요</h1>
          <p className={styles.subtitle} role="status">
            반경 3km 안 동네를 내 기준으로 채점해요.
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
          뒤로 가면 비교를 멈추고 확인 결과로 돌아가요.
        </p>
      </main>
    </div>
  );
}

function CurrentBox({
  dongName,
  score,
}: {
  dongName: string;
  score: number | null;
}) {
  return (
    <div className={n.current}>
      <span className={n.currentLabel}>
        현재<strong>{dongName}</strong>
      </span>
      <span className={n.currentScore}>
        {score === null ? '점수 없음' : `${score}점`}
      </span>
    </div>
  );
}

// C3 더 나은 동네 (최대 2곳)
function Recommended({
  data,
  dongName,
  onBack,
  onOpen,
}: {
  data: NeighborhoodRecommendation;
  dongName: string;
  onBack: () => void;
  onOpen: (candidate: NeighborhoodCandidate) => void;
}) {
  const [info, setInfo] = useState(false);
  return (
    <div className={styles.screen}>
      <NeighborhoodNav
        title="더 나은 동네"
        onBack={onBack}
        backLabel="확인 결과로 돌아가기"
      />
      <main className={styles.message}>
        <div className={styles.heading}>
          <h1 className={styles.title}>
            조금만 옮기면,{'\n'}더 잘 맞는 동네가 있어요
          </h1>
          <p className={styles.subtitle}>
            현재 위치에서 3km 이내, 같은 기준으로 비교한{' '}
            <span className={styles.nowrap}>
              예상 점수{' '}
              <button
                type="button"
                className={`${styles.infoButton} ${styles.inlineInfo}`}
                aria-label="예상 점수 안내"
                onClick={() => setInfo(true)}
              >
                <InfoIcon width={12} height={12} />
              </button>
            </span>
          </p>
        </div>
        <CurrentBox dongName={dongName} score={data.current.estimatedScore} />
        <ol className={n.list}>
          {data.candidates.map((candidate, index) => (
            <li key={candidate.bjdCode}>
              <CandidateCard
                candidate={candidate}
                rank={index + 1}
                onOpen={() => onOpen(candidate)}
              />
            </li>
          ))}
        </ol>
        <p className={n.rule}>
          출퇴근은 동 중심에서 지하철로 가는 예상 시간이에요.
          {'\n'}정확한 시간은 동네를 누른 뒤 실제 집 주소로 확인해요.
        </p>
      </main>
      {info && (
        <EstimateInfo
          dongName={dongName}
          currentScore={data.current.estimatedScore}
          onClose={() => setInfo(false)}
        />
      )}
    </div>
  );
}

function CandidateCard({
  candidate,
  rank,
  onOpen,
}: {
  candidate: NeighborhoodCandidate;
  rank: number;
  onOpen: () => void;
}) {
  return (
    <button type="button" className={n.card} onClick={onOpen}>
      <span className={n.cardTop}>
        <span className={n.no}>{String(rank).padStart(2, '0')}</span>
        <span className={n.gain}>+{candidate.scoreGain}점</span>
      </span>
      <span className={n.cardHead}>
        <strong className={n.name}>
          {candidate.dongName}
          <span className={n.sgg}>{candidate.sggName}</span>
        </strong>
        <span className={n.score}>예상 {candidate.estimatedScore}점</span>
      </span>
      <span className={n.metrics}>
        <span className={n.metric}>
          <span className={n.metricLabel}>보통 가격 (월세)</span>
          <span className={n.metricValue}>
            {manwon(candidate.medianConvertedRent)}
          </span>
          <span className={n.metricHint}>{priceHint(candidate)}</span>
          <span className={n.metricHint}>
            거래 {candidate.dealCount}건 기준
          </span>
        </span>
        <span className={n.metric}>
          <span className={n.metricLabel}>출퇴근 (예상)</span>
          <span className={n.metricValue}>
            {candidate.commuteMinutes === null
              ? '알 수 없음'
              : `${candidate.commuteMinutes}분`}
          </span>
          <span className={n.metricHint}>지하철 기준</span>
        </span>
        <span className={n.metric}>
          <span className={n.metricLabel}>생활 시설 (예상)</span>
          <span className={n.metricValue}>
            {candidate.amenityScore === null
              ? '알 수 없음'
              : `${candidate.amenityScore}점`}
          </span>
          <span className={n.metricHint}>동 중심 기준</span>
        </span>
      </span>
      <span className={n.link}>
        현재 위치에서 {formatRadius(candidate.distanceMeters)}, 전체 리포트 보기
        →
      </span>
    </button>
  );
}

// C3N 추천 없음
function NoBetter({
  data,
  dongName,
  onBack,
  onOtherHouse,
  onCriteria,
}: {
  data: NeighborhoodRecommendation;
  dongName: string;
  onBack: () => void;
  onOtherHouse: () => void;
  onCriteria: () => void;
}) {
  return (
    <div className={styles.screen}>
      <NeighborhoodNav
        title="더 나은 동네"
        onBack={onBack}
        backLabel="확인 결과로 돌아가기"
      />
      <main className={styles.message}>
        <div className={styles.heading}>
          <h1 className={styles.title}>
            {data.comparedCount > 0
              ? '주변 3km에서\n추천 조건에 맞는 동네를 찾지 못했어요'
              : '비교할 거래 자료가 부족해요'}
          </h1>
          <p className={styles.subtitle}>
            {data.comparedCount > 0
              ? `동네 ${data.comparedCount}곳을 같은 기준으로 비교했어요.`
              : '비교할 만큼 거래가 있는 동네가 없었어요.'}
          </p>
        </div>
        <CurrentBox dongName={dongName} score={data.current.estimatedScore} />
        <div className={n.tips}>
          <p className={n.tipsTitle}>이런 방법이 있어요</p>
          <ul className={n.tipsBody}>
            <li>중요도를 바꿔 다시 보기</li>
            <li>생활 시설 순위 바꾸기</li>
            <li>다른 위치의 집 확인하기</li>
          </ul>
        </div>
        <p className={n.rule}>
          원래보다 {MIN_SCORE_GAIN}점 이상 높고 거래가 충분한 곳만 추천해요.
        </p>
      </main>
      <footer className={styles.footer}>
        <button type="button" className={styles.primary} onClick={onOtherHouse}>
          다른 집 확인하기
        </button>
        <button type="button" className={styles.secondary} onClick={onCriteria}>
          기준 바꾸기
        </button>
      </footer>
    </div>
  );
}

// 홈에서 시작하면 홈 아이콘으로 홈에, 저장한 집에서 시작하면 X로 그 상세에 돌아간다
function NeighborhoodNav(props: ComponentProps<typeof ResultNav>) {
  const { exit, exitHome } = useCheck();
  const { askHome, dialog } = useConfirmHome(exit, !exitHome);
  return (
    <>
      <ResultNav {...props} onExit={askHome} exitHome={exitHome} />
      {dialog}
    </>
  );
}
