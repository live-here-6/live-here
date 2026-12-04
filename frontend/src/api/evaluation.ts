import {
  AMENITY_RANK_WEIGHTS,
  type AmenityType,
} from '../constants/amenity.ts';
import { SCORE_CURVE } from '../constants/score.ts';
import type { CheckRequest } from '../pages/check/checkState.ts';
import { convertedRent } from '../utils/house.ts';
import { curveScore, divideRoundHalfUp } from '../utils/score.ts';
import { request } from './client.ts';
import { mockDelay, USE_MOCK } from './mock.ts';

// 집 평가에 쓰는 세 API (API 명세 12/4). 기준점 좌표 한 점(lat, lng)을 세 API에 똑같이 보낸다.
// 항목 점수는 서버가 꺾은선으로 계산한 정수다. 합산 점수와 판정은 프론트가 계산한다 (utils/score.ts)

// 가격 비교에 쓴 실거래 한 건. 좌표는 없고 지번 주소만 있다 (보안각서)
export interface ComparedDeal {
  address: string;
  buildingName: string | null;
  floor: number | null;
  exclusiveArea: number;
  contractType: 'NEW' | 'RENEWAL' | 'UNKNOWN';
  deposit: number;
  monthlyRent: number;
  convertedRent: number;
  contractDate: string;
}

// GET /api/rent-comparisons. 1km에서도 5건 미만이면 자료 부족이라 priceScore, medianConvertedRent,
// diffRate가 null이다 (E2). 환산 금액은 반올림 전 값이라 화면에서 소수 한 자리로 보여 준다
export interface PriceEvaluation {
  priceScore: number | null;
  medianConvertedRent: number | null;
  inputConvertedRent: number;
  diffRate: number | null;
  dealCount: number;
  radiusMeters: number;
  areaMin: number;
  // LARGE 구간이면 위로 제한이 없어 null
  areaMax: number | null;
  deals: ComparedDeal[];
}

// GET /api/commutes. 회사 좌표는 서버가 나의 기준으로 찾는다.
// 회사 좌표나 경로를 못 찾으면 네 값이 모두 null이라 출퇴근을 빼고 다시 계산한다
export interface Commute {
  totalMinutes: number | null;
  walkMinutes: number | null;
  transferCount: number | null;
  commuteScore: number | null;
}

// SATISFIED: 10분 이내, A_BIT_FAR: 10분 초과 15분 이내, FAR: 15분 초과 또는 없음
export type AmenityStatus = 'SATISFIED' | 'A_BIT_FAR' | 'FAR';

export interface AmenityItem {
  rank: number;
  type: AmenityType;
  // 반경 1.5km 안에 없으면 null (0점)
  nearestWalkMinutes: number | null;
  status: AmenityStatus;
  countWithin500m: number;
  score: number;
}

// GET /api/amenities
export interface Amenities {
  amenityScore: number;
  satisfiedCount: number;
  totalCount: number;
  items: AmenityItem[];
}

export function getPriceEvaluation(
  check: CheckRequest,
): Promise<PriceEvaluation> {
  if (USE_MOCK) return mockDelay(mockPriceEvaluation(check), 500);
  const params = new URLSearchParams({
    lat: String(check.lat),
    lng: String(check.lng),
    buildingType: check.buildingType,
    deposit: String(check.deposit),
    monthlyRent: String(check.monthlyRent),
  });
  if (check.exclusiveArea !== null) {
    params.set('exclusiveArea', String(check.exclusiveArea));
  }
  if (check.areaBand !== null) params.set('areaBand', check.areaBand);
  return request<PriceEvaluation>(`/api/rent-comparisons?${params}`);
}

export function getCommute(lat: number, lng: number): Promise<Commute> {
  if (USE_MOCK) return mockDelay(mockCommute(), 700);
  const params = new URLSearchParams({
    fromLat: String(lat),
    fromLng: String(lng),
  });
  return request<Commute>(`/api/commutes?${params}`);
}

// types는 나의 기준의 시설 순서(1순위부터) 그대로 보낸다
export function getAmenities(
  lat: number,
  lng: number,
  types: AmenityType[],
): Promise<Amenities> {
  if (USE_MOCK) return mockDelay(mockAmenities(types), 600);
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    types: types.join(','),
  });
  return request<Amenities>(`/api/amenities?${params}`);
}

// ---- mock: 출퇴근, 생활 인프라 API가 나오기 전에 화면을 먼저 만든다 (코드 컨벤션 9번) ----

// 위치별로 결과 상태를 바꿔 볼 수 있게 한다
// - 신림동 1420-3: 자료 부족 (E2)
// - 역삼 오피스텔: 1km로 넓힘 (B3R)
const MOCK_MEDIAN = 60;
const MOCK_PRICE_CASE: Record<string, { dealCount: number; radius: number }> = {
  '신림동 1420-3': { dealCount: 3, radius: 1000 },
  '역삼동 737': { dealCount: 9, radius: 1000 },
};

function mockPriceEvaluation(check: CheckRequest): PriceEvaluation {
  const { dealCount, radius } = MOCK_PRICE_CASE[check.placeName] ?? {
    dealCount: 14,
    radius: 500,
  };
  const input = convertedRent(
    check.deposit,
    check.monthlyRent,
    check.buildingType,
  );
  const [areaMin, areaMax] =
    check.exclusiveArea !== null
      ? [check.exclusiveArea * 0.8, check.exclusiveArea * 1.2]
      : ({ SMALL: [0, 20], MEDIUM: [20, 33], LARGE: [33, null] } as const)[
          check.areaBand ?? 'MEDIUM'
        ];
  const enough = dealCount >= 5;
  const diffRate = enough
    ? Math.round(((input - MOCK_MEDIAN) / MOCK_MEDIAN) * 1000) / 10
    : null;
  return {
    priceScore:
      diffRate === null ? null : curveScore(SCORE_CURVE.price, diffRate),
    medianConvertedRent: enough ? MOCK_MEDIAN : null,
    inputConvertedRent: input,
    diffRate,
    dealCount,
    radiusMeters: radius,
    areaMin,
    areaMax,
    deals: [],
  };
}

function mockCommute(): Commute {
  const totalMinutes = 38;
  return {
    totalMinutes,
    walkMinutes: 9,
    transferCount: 1,
    commuteScore: curveScore(SCORE_CURVE.commute, totalMinutes),
  };
}

// 가장 가까운 곳까지 걸어서 몇 분인지 (가짜 값). 도서관은 반경 안에 없는 경우
const MOCK_WALK_MINUTES: Record<AmenityType, number | null> = {
  SUBWAY: 4,
  MART: 7,
  PARK: 13,
  CONVENIENCE_STORE: 2,
  DAISO: 9,
  HOSPITAL: 6,
  PHARMACY: 5,
  GYM: 11,
  LIBRARY: null,
};

function amenityStatus(minutes: number | null): AmenityStatus {
  if (minutes === null || minutes > 15) return 'FAR';
  return minutes > 10 ? 'A_BIT_FAR' : 'SATISFIED';
}

function mockAmenities(types: AmenityType[]): Amenities {
  const rankWeights = AMENITY_RANK_WEIGHTS[types.length] ?? [];
  const items = types.map((type, index): AmenityItem => {
    const minutes = MOCK_WALK_MINUTES[type];
    return {
      rank: index + 1,
      type,
      nearestWalkMinutes: minutes,
      status: amenityStatus(minutes),
      countWithin500m: minutes !== null && minutes <= 6 ? 2 : 0,
      score: minutes === null ? 0 : curveScore(SCORE_CURVE.facility, minutes),
    };
  });
  const weighted = items.reduce(
    (sum, item, index) => sum + item.score * (rankWeights[index] ?? 0),
    0,
  );
  return {
    amenityScore: divideRoundHalfUp(weighted, 100),
    satisfiedCount: items.filter((item) => item.status === 'SATISFIED').length,
    totalCount: items.length,
    items,
  };
}
