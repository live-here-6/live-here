import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router';
import { getCriteria } from '../../api/criteria.ts';
import { evaluateHouse, scoredAmenities } from '../../api/evaluation.ts';
import {
  locateDong,
  type NeighborhoodCandidate,
} from '../../api/neighborhood.ts';
import type { ItemScores, Weights } from '../../constants/score.ts';
import { calculateScore } from '../../utils/score.ts';
import {
  CHECK_PATH,
  draftToRequest,
  useCheck,
  type CheckRequest,
} from './checkState.ts';
import styles from './Result.module.css';
import ResultNav from './ResultNav.tsx';
import ResultReport from './ResultReport.tsx';
import ModalLayer from '../../components/ModalLayer.tsx';
import { useBack } from '../../hooks/useBack.ts';

// C4 대안 동네 리포트: 추천받은 동의 주소를 카카오로 바꾼 좌표(동 중심 근처)에서 같은 조건으로 총평가를 한 번 부른다.
// 출퇴근은 여기서 실제 카카오 경로로 다시 본다. 좌표는 메모리에만 두고, 저장은 B1에서 실제 주소로만 한다 (12/5)
// 가격은 C3 카드가 이미 낸 비교(그 동 보통 가격 vs 지금 내는 금액)를 그대로 쓴다. 입력 금액을 동 중심에서 다시 재면
// C3 예상 점수와 크게 어긋나서다 (12/7)
export default function NeighborhoodReportPage() {
  const { bjdCode } = useParams();
  const [searchParams] = useSearchParams();
  const sggName = searchParams.get('sgg') ?? '';
  const dongName = searchParams.get('dong') ?? '';
  const candidate = (
    useLocation().state as { candidate?: NeighborhoodCandidate } | null
  )?.candidate;
  const { draft, saved, restartInput, exit } = useCheck();
  // 저장 안 한 원래 결과를 두고 이 동네에서 새로 찾을 때 묻는다 (D4와 같은 확인)
  const [confirming, setConfirming] = useState(false);
  const check = draftToRequest(draft);

  const criteria = useQuery({ queryKey: ['criteria'], queryFn: getCriteria });
  const point = useQuery({
    queryKey: ['dong-point', sggName, dongName],
    queryFn: () => locateDong(sggName, dongName),
    enabled: sggName !== '' && dongName !== '',
  });
  const dongCheck: CheckRequest | null =
    check && point.data
      ? {
          ...check,
          lat: point.data.lat,
          lng: point.data.lng,
          bdMgtSn: null,
          locationSource: 'DONG',
          placeName: `${sggName} ${dongName}`,
          dongName,
        }
      : null;
  const evaluation = useQuery({
    queryKey: ['evaluation', dongCheck, criteria.data],
    queryFn: () => evaluateHouse(dongCheck!),
    enabled: dongCheck !== null && !!criteria.data,
  });
  const [weights, setWeights] = useState<Weights | null>(null);

  const backToList = useBack(CHECK_PATH.NEIGHBORHOODS);
  if (!check || !bjdCode || sggName === '' || dongName === '') {
    return <Navigate to={CHECK_PATH.INPUT} replace />;
  }
  // 새로고침이나 주소 직접 입력으로 C3 카드 없이 들어오면 목록부터 다시 본다
  if (candidate?.bjdCode !== bjdCode) {
    return <Navigate to={CHECK_PATH.NEIGHBORHOODS} replace />;
  }
  // 기준이 없으면 평가를 부를 수 없다 (결과 화면과 같이 기준 만들기로 보낸다)
  if (criteria.isSuccess && criteria.data === null) {
    return <Navigate to="/onboarding" replace />;
  }

  const failed =
    [criteria, point, evaluation].some((q) => q.isError && !q.isFetching) ||
    (point.isSuccess && point.data === null);
  if (failed) {
    return (
      <div className={styles.screen}>
        <ResultNav
          title="연결 오류"
          onBack={backToList}
          backLabel="더 나은 동네로 돌아가기"
        />
        <main className={styles.message}>
          <div className={styles.heading}>
            <h1 className={styles.title}>잠시 연결이{'\n'}불안정해요</h1>
            <p className={styles.subtitle} role="alert">
              {dongName} 평가 정보를 받아 오지 못했어요.
            </p>
          </div>
        </main>
        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              for (const q of [criteria, point, evaluation]) {
                if (q.isError || q.data === null) void q.refetch();
              }
            }}
          >
            다시 시도
          </button>
        </footer>
      </div>
    );
  }

  if (!criteria.data || !evaluation.data || !dongCheck) {
    return (
      <div className={styles.screen}>
        <ResultNav
          title="살펴보는 중"
          onBack={backToList}
          backLabel="더 나은 동네로 돌아가기"
        />
        <main className={styles.message} aria-busy="true">
          <div className={styles.heading}>
            <h1 className={styles.title}>{dongName}을 살펴보고 있어요</h1>
            <p className={styles.subtitle} role="status">
              같은 조건으로 가격, 출퇴근, 생활 시설을 확인해요.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const { price, commute, amenity } = evaluation.data;
  const amenities = scoredAmenities(amenity);
  const hasAmenities = criteria.data.amenities.length > 0;
  const scores: ItemScores = {
    price: candidate.priceScore,
    commute: commute.commuteScore,
    amenity: amenities?.amenityScore ?? null,
  };

  // 동 중심 좌표는 실제 집이 아니라 저장하지 않는다. 그 동에서 본 집의 주소와 가격으로 B1부터 다시 확인한다.
  // 원래 B1 기록 칸으로 되돌아가므로 원래 결과는 사라진다 (12/8 결정, #165)
  const findHouse = () =>
    restartInput({
      location: null,
      depositText: '',
      monthlyRentText: '',
      neighborhood: {
        name: `${sggName} ${dongName}`,
        lat: dongCheck.lat,
        lng: dongCheck.lng,
      },
    });

  return (
    <>
      <ResultReport
        check={dongCheck}
        criteria={criteria.data}
        price={price}
        commute={commute}
        amenities={amenities}
        amenityFailed={hasAmenities && !amenities}
        scores={scores}
        // 가격 점수를 C3 것으로 바꿨으니 총점도 그 점수로 다시 계산한다
        serverResult={calculateScore(scores, evaluation.data.weights)}
        customWeights={weights !== null}
        weights={weights ?? evaluation.data.weights}
        onChangeWeights={setWeights}
        onBack={backToList}
        onExit={exit}
        alternative={{
          candidate,
          onFindHouse: saved ? findHouse : () => setConfirming(true),
        }}
      />
      {confirming && (
        <ModalLayer
          className={styles.sheetLayer}
          onClose={() => setConfirming(false)}
        >
          <div
            className={styles.dim}
            onClick={() => setConfirming(false)}
            aria-hidden="true"
          />
          <div
            className={styles.dialog}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="find-house-title"
          >
            <h2 id="find-house-title" className={styles.sheetTitle}>
              저장하지 않은 결과는 사라져요
            </h2>
            <p className={styles.lead}>
              원래 집 결과를 남기려면 확인 결과로 돌아가 저장해 주세요.
            </p>
            <div className={`${styles.secondaryRow} ${styles.evenRow}`}>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => setConfirming(false)}
                data-autofocus
              >
                취소
              </button>
              <button
                type="button"
                className={styles.primary}
                onClick={findHouse}
              >
                그냥 진행
              </button>
            </div>
          </div>
        </ModalLayer>
      )}
    </>
  );
}
