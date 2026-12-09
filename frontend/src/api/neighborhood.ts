import type { Weights } from '../constants/score.ts';
import type { CheckRequest } from '../pages/check/checkState.ts';
import { request } from './client.ts';
import { addressToCoord } from './kakaoMap.ts';
import { mockDelay, USE_MOCK } from './mock.ts';

// 더 나은 동네 POST /api/neighborhood-recommendations. 총평가와 같은 입력을 보내면
// 지금 집 반경 3km 안 법정동을 나의 기준으로 채점해, 지금보다 10점 이상 높은 곳을 최대 2곳 준다 (PRD FR-RC-02~04).
// 출퇴근은 지하철 공식 추정, 생활은 동 중심 근처 기준이라 "예상 점수"로만 보여 주고 판정은 내지 않는다.
// 좌표는 응답에 없다. 상세(C4)는 동 이름을 카카오로 바꿔 총평가를 한 번 더 부른다.
// resultScore(결과 화면 총점)를 주면 지금 집 점수로 그대로 보여 주고, 후보는 이 점수와
// 같은 공식 예상 점수 둘 다보다 10점 이상 높아야 한다 (#157 U-05)

export interface CurrentEstimate {
  estimatedScore: number | null;
  priceScore: number | null;
  commuteMinutes: number | null;
  commuteScore: number | null;
  amenityScore: number | null;
}

export interface NeighborhoodCandidate {
  bjdCode: string;
  sggName: string;
  dongName: string;
  // 지금 집에서 그 동 대표점까지 직선거리, 100m 단위
  distanceMeters: number;
  dealCount: number;
  // 그 동 거래의 월세로 치면 보통 가격 (만원)
  medianConvertedRent: number;
  // 지금 내는 금액보다 그 동 보통 가격이 비싼 정도(%). 음수면 더 저렴
  priceDiffRate: number | null;
  priceScore: number | null;
  commuteMinutes: number | null;
  commuteScore: number | null;
  // TRANSIT = 상세(C4)와 같은 카카오 대중교통 경로, SUBWAY_ESTIMATE = 경로 조회가 안 돼 지하철 기준 추정
  commuteSource: CommuteSource;
  // 환승 횟수. TRANSIT일 때만
  transferCount: number | null;
  amenityScore: number | null;
  estimatedScore: number;
  scoreGain: number;
}

export type CommuteSource = 'TRANSIT' | 'SUBWAY_ESTIMATE';

export interface NeighborhoodRecommendation {
  current: CurrentEstimate;
  comparedCount: number;
  candidates: NeighborhoodCandidate[];
  weights: Weights;
}

export function recommendNeighborhoods(
  check: CheckRequest,
  resultScore: number | null,
  // 결과 화면에서 바꾼 중요도. null이면 서버가 나의 기준 중요도를 쓴다
  weights: Weights | null = null,
): Promise<NeighborhoodRecommendation> {
  if (USE_MOCK)
    return mockDelay(mockRecommendation(check, resultScore, weights), 1500);
  const params = new URLSearchParams({
    ...(resultScore !== null && { resultScore: String(resultScore) }),
    ...(weights && {
      priceWeight: String(weights.price),
      commuteWeight: String(weights.commute),
      amenityWeight: String(weights.amenity),
    }),
  });
  return request<NeighborhoodRecommendation>(
    `/api/neighborhood-recommendations${params.size > 0 ? `?${params}` : ''}`,
    {
      method: 'POST',
      body: {
        lat: check.lat,
        lng: check.lng,
        ...(check.bdMgtSn !== null && { bdMgtSn: check.bdMgtSn }),
        buildingType: check.buildingType,
        deposit: check.deposit,
        monthlyRent: check.monthlyRent,
        exclusiveArea: check.exclusiveArea,
      },
    },
  );
}

// 상세(C4)에서 카카오 주소 검색에 넣는 동 주소. 서버가 생활 점수를 낼 때와 같은 문자열이다
export function dongAddress(sggName: string, dongName: string): string {
  return `서울특별시 ${sggName} ${dongName}`;
}

// mock: 월세가 70만원 이상이면 추천이 나오고, 아니면 추천 없음(C3N)
function mockRecommendation(
  check: CheckRequest,
  resultScore: number | null,
  customWeights: Weights | null,
): NeighborhoodRecommendation {
  const weights = customWeights ?? { price: 40, commute: 35, amenity: 25 };
  const current = {
    estimatedScore: resultScore ?? 66,
    priceScore: 50,
    commuteMinutes: 41,
    commuteScore: 75,
    amenityScore: 70,
  };
  if (check.monthlyRent < 70) {
    return { current, comparedCount: 9, candidates: [], weights };
  }
  return {
    current,
    comparedCount: 9,
    weights,
    candidates: [
      {
        bjdCode: '1162010200',
        sggName: '관악구',
        dongName: '신림동',
        distanceMeters: 1200,
        dealCount: 38,
        medianConvertedRent: 61.2,
        priceDiffRate: -9.1,
        priceScore: 98,
        commuteMinutes: 38,
        commuteScore: 79,
        commuteSource: 'TRANSIT',
        transferCount: 1,
        amenityScore: 70,
        estimatedScore: 84,
        scoreGain: 84 - current.estimatedScore,
      },
      {
        bjdCode: '1159010700',
        sggName: '동작구',
        dongName: '상도동',
        distanceMeters: 2400,
        dealCount: 21,
        medianConvertedRent: 63.0,
        priceDiffRate: -6.4,
        priceScore: 93,
        commuteMinutes: 44,
        commuteScore: 71,
        commuteSource: 'SUBWAY_ESTIMATE',
        transferCount: null,
        amenityScore: 60,
        estimatedScore: 77,
        scoreGain: 77 - current.estimatedScore,
      },
    ],
  };
}

// 상세(C4)의 기준점: 동 주소를 카카오 주소 검색으로 바꾼 좌표 (동 중심 근처). 저장하지 않는다
export async function locateDong(
  sggName: string,
  dongName: string,
): Promise<{ lat: number; lng: number } | null> {
  if (USE_MOCK) return mockDelay({ lat: 37.4842, lng: 126.9297 }, 100);
  const coord = await addressToCoord(dongAddress(sggName, dongName));
  return coord && { lat: coord.lat, lng: coord.lng };
}
