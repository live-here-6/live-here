import { useQuery } from '@tanstack/react-query';
import { quotaLimit } from '../../api/client.ts';
import { useState } from 'react';
import {
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router';
import { getCriteria } from '../../api/criteria.ts';
import {
  getAmenities,
  scoredAmenities,
  type Commute,
  type PriceEvaluation,
} from '../../api/evaluation.ts';
import {
  locateDong,
  type NeighborhoodCandidate,
} from '../../api/neighborhood.ts';
import type { ItemScores, Weights } from '../../constants/score.ts';
import { compareRange, convertedRent } from '../../utils/house.ts';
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
import { useBack } from '../../hooks/useBack.ts';
import NeighborhoodMap from './NeighborhoodMap.tsx';

// C4 대안 동네 리포트: 추천받은 동의 주소를 카카오로 바꾼 좌표(동 중심 근처)에서 생활 시설만 조회한다.
// 가격과 출퇴근은 C3 카드 값을 그대로 쓴다. 가격은 그 동 보통 가격 vs 지금 내는 금액 (12/7),
// 출퇴근은 동 중심에서 지하철 기준 예상 시간이다. 동 중심은 실제 집이 아니라 카카오 경로로 재도 정확하지 않고,
// 하루 1000건인 대중교통 한도를 결과 화면에 남겨 두려고 경로를 부르지 않는다 (12/9). 그래서 목록과 점수가 같다.
// 좌표는 메모리에만 두고, 저장은 B1에서 실제 주소로만 한다 (12/5)
export default function NeighborhoodReportPage() {
  const { bjdCode } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const nearby = searchParams.get('view') === 'nearby';
  const sggName = searchParams.get('sgg') ?? '';
  const dongName = searchParams.get('dong') ?? '';
  const candidate = (
    location.state as { candidate?: NeighborhoodCandidate } | null
  )?.candidate;
  const { draft, restartInput, exit, exitHome } = useCheck();
  // 저장 안 한 원래 결과를 두고 이 동네에서 새로 찾을 때 묻는다 (D4와 같은 확인)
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
  const amenityTypes = criteria.data?.amenities ?? [];
  const amenity = useQuery({
    queryKey: ['dong-amenities', point.data, amenityTypes],
    queryFn: () => getAmenities(point.data!.lat, point.data!.lng, amenityTypes),
    enabled: !!point.data && amenityTypes.length > 0,
  });
  // 결과 화면에서 바꾼 중요도로 시작한다 (#157). 여기서 바꾼 값은 이 리포트에만 쓴다
  const [weights, setWeights] = useState<Weights | null>(draft.weights ?? null);

  const backToList = useBack(CHECK_PATH.NEIGHBORHOODS);
  const reportParams = new URLSearchParams(searchParams);
  reportParams.delete('view');
  const closeMap = useBack(`${location.pathname}?${reportParams}`);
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
    [criteria, point, amenity].some((q) => q.isError && !q.isFetching) ||
    (point.isSuccess && point.data === null);
  if (failed) {
    const limited = [criteria, point, amenity].some(
      (q) => quotaLimit(q.error) !== null,
    );
    return (
      <div className={styles.screen}>
        <ResultNav
          title={limited ? '확인 횟수 초과' : '연결 오류'}
          onBack={backToList}
          backLabel="더 나은 동네로 돌아가기"
        />
        <main className={styles.message}>
          <div className={styles.heading}>
            <h1 className={styles.title}>
              {limited
                ? '잠시 후 다시 시도해 주세요'
                : '정보를 불러오지 못했어요'}
            </h1>
            <p className={styles.subtitle} role="alert">
              {limited
                ? '짧은 시간에 확인을 많이 했어요.\n1분 뒤에 다시 시도해 주세요.'
                : `${dongName} 평가 정보를 받아 오지 못했어요.`}
            </p>
          </div>
        </main>
        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              for (const q of [criteria, point, amenity]) {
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

  const hasAmenities = !!criteria.data && criteria.data.amenities.length > 0;
  if (!criteria.data || !dongCheck || (hasAmenities && !amenity.data)) {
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

  const amenities = amenity.data ? scoredAmenities(amenity.data) : null;
  // 가격 칸은 C3 카드의 비교를 보여 준다. 반경, 면적, 거래 목록은 쓰지 않는다
  const price: PriceEvaluation = {
    priceScore: candidate.priceScore,
    medianConvertedRent: candidate.medianConvertedRent,
    inputConvertedRent: convertedRent(
      dongCheck.deposit,
      dongCheck.monthlyRent,
      dongCheck.buildingType,
    ),
    diffRate: candidate.priceDiffRate,
    dealCount: candidate.dealCount,
    radiusMeters: 0,
    // 동 거래도 같은 면적 범위(±20%)로 비교한다. 안내 시트에 쓴다
    areaMin: compareRange(dongCheck.exclusiveArea)[0],
    areaMax: compareRange(dongCheck.exclusiveArea)[1],
    deals: [],
  };
  // 지하철 기준 예상이라 도보, 환승은 없다
  const commute: Commute = {
    totalMinutes: candidate.commuteMinutes,
    walkMinutes: null,
    transferCount: null,
    commuteScore: candidate.commuteScore,
  };
  const scores: ItemScores = {
    price: candidate.priceScore,
    commute: candidate.commuteScore,
    amenity: amenities?.amenityScore ?? null,
  };

  // 동 중심 좌표는 실제 집이 아니라 저장하지 않는다. 그 동에서 본 집의 주소와 가격으로 B1부터 다시 확인한다.
  // 원래 입력은 보관했다가 뒤로 가면 되살려서 다른 추천도 다시 볼 수 있다 (#170)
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
      <div hidden={nearby}>
        <ResultReport
          hidden={nearby}
          check={dongCheck}
          criteria={criteria.data}
          price={price}
          commute={commute}
          amenities={amenities}
          amenityFailed={hasAmenities && !amenities}
          scores={scores}
          // 항목 점수가 모두 C3 값이라 총점도 화면에서 계산한다 (목록 예상 점수와 같다)
          serverResult={calculateScore(scores, criteria.data.weights)}
          customWeights={weights !== null}
          weights={weights ?? criteria.data.weights}
          onChangeWeights={setWeights}
          onBack={backToList}
          onExit={exit}
          exitHome={exitHome}
          alternative={{
            candidate,
            onFindHouse: findHouse,
            onOpenMap: () => {
              const params = new URLSearchParams(searchParams);
              params.set('view', 'nearby');
              setSearchParams(params, { state: location.state });
            },
          }}
        />
      </div>
      {nearby && (
        <NeighborhoodMap
          check={dongCheck}
          places={amenities?.items ?? []}
          onBack={closeMap}
          onExit={exit}
          toSaved={!exitHome}
        />
      )}
    </>
  );
}
