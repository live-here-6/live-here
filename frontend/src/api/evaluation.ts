import {
  AMENITY_RANK_WEIGHTS,
  type AmenityType,
} from '../constants/amenity.ts';
import { SCORE_CURVE, type Weights } from '../constants/score.ts';
import type { Verdict } from '../constants/verdict.ts';
import type { CheckRequest } from '../pages/check/checkState.ts';
import { convertedRent } from '../utils/house.ts';
import {
  calculateScore,
  curveScore,
  divideRoundHalfUp,
} from '../utils/score.ts';
import { getCriteria } from './criteria.ts';
import { request } from './client.ts';
import { mockDelay, USE_MOCK } from './mock.ts';

// 집 총평가 POST /api/evaluations (#90). 기준점 좌표 한 점과 집 조건을 보내면 서버가 나의 기준으로
// 가격, 출퇴근, 생활 시설을 한 번에 평가하고 총점과 판정까지 준다.
// 결과 화면에서 중요도를 바꾸면 받은 항목 점수로 프론트가 다시 계산한다 (utils/score.ts). API는 다시 부르지 않는다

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

// 가격 평가. 1km에서도 5건 미만이면 자료 부족이라 priceScore, medianConvertedRent,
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

// 출퇴근 평가. 회사 좌표는 서버가 나의 기준으로 찾는다.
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

// 생활 시설 평가
export interface Amenities {
  amenityScore: number;
  satisfiedCount: number;
  totalCount: number;
  items: AmenityItem[];
}

// 서버가 주는 생활 시설 평가. 시설을 고르지 않았으면 items가 빈 목록이고 점수가 null,
// 카카오 조회 제한(429)이면 네 값이 모두 null이다. 둘 다 생활 시설을 빼고 계산한다
export interface AmenityResponse {
  amenityScore: number | null;
  satisfiedCount: number | null;
  totalCount: number | null;
  items: AmenityItem[] | null;
}

// 점수가 있는 생활 시설 결과만 Amenities로 쓴다
export function scoredAmenities(amenity: AmenityResponse): Amenities | null {
  const { amenityScore, satisfiedCount, totalCount, items } = amenity;
  if (
    amenityScore === null ||
    satisfiedCount === null ||
    totalCount === null ||
    items === null
  ) {
    return null;
  }
  return { amenityScore, satisfiedCount, totalCount, items };
}

export interface TotalEvaluation {
  // 남은 비중으로 다시 나눈 총점. 계산할 항목이 없으면 셋 다 null
  totalScore: number | null;
  displayScore: number | null;
  verdict: Verdict | null;
  price: PriceEvaluation;
  commute: Commute;
  amenity: AmenityResponse;
  // 나의 기준의 원래 비중 (다시 나누기 전)
  weights: Weights;
}

// 전용면적과 크기 구간은 둘 중 하나만 보낸다
export function evaluateHouse(check: CheckRequest): Promise<TotalEvaluation> {
  if (USE_MOCK) {
    return mockEvaluation(check).then((result) => mockDelay(result, 900));
  }
  return request<TotalEvaluation>('/api/evaluations', {
    method: 'POST',
    body: {
      lat: check.lat,
      lng: check.lng,
      // 주소로 정했으면 건물관리번호로 내비DB 건물 좌표에서 시세를 비교한다
      ...(check.bdMgtSn !== null && { bdMgtSn: check.bdMgtSn }),
      buildingType: check.buildingType,
      deposit: check.deposit,
      monthlyRent: check.monthlyRent,
      ...(check.exclusiveArea !== null
        ? { exclusiveArea: check.exclusiveArea }
        : { areaBand: check.areaBand }),
    },
  });
}

// ---- mock: 백엔드 없이 화면을 확인한다 (코드 컨벤션 9번) ----

// 서버처럼 저장된 나의 기준으로 평가한다
async function mockEvaluation(check: CheckRequest): Promise<TotalEvaluation> {
  const criteria = await getCriteria();
  if (!criteria) throw new Error('나의 기준이 없어요');
  const price = mockPriceEvaluation(check);
  const commute = mockCommute();
  const amenity: AmenityResponse =
    criteria.amenities.length > 0
      ? mockAmenities(criteria.amenities)
      : { amenityScore: null, satisfiedCount: 0, totalCount: 0, items: [] };
  const result = calculateScore(
    {
      price: price.priceScore,
      commute: commute.commuteScore,
      amenity: amenity.amenityScore,
    },
    criteria.weights,
  );
  return {
    totalScore: result?.totalScore ?? null,
    displayScore: result?.displayScore ?? null,
    verdict: result?.verdict ?? null,
    price,
    commute,
    amenity,
    weights: criteria.weights,
  };
}

// 위치별로 결과 상태를 바꿔 볼 수 있게 한다
// - 신림로 59: 자료 부족 (E2)
// - 역삼 오피스텔: 1km로 넓힘 (B3R)
const MOCK_MEDIAN = 60;
const MOCK_PRICE_CASE: Record<string, { dealCount: number; radius: number }> = {
  '서울특별시 관악구 신림로 59 (신림동)': { dealCount: 3, radius: 1000 },
  '역삼 오피스텔': { dealCount: 9, radius: 1000 },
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
    deals: mockDeals(check, dealCount, radius),
  };
}

// 주변 거래 (C1). 실제 API는 반경 안의 거래만 주므로, 집 위치에서 가장 가까운 mock 동네의 지번을 쓴다.
// 지번은 카카오 주소 검색으로 반경 안에 찍히는 것을 골랐다 (near: 500m 안, far: 500m에서 1km).
// near 첫 두 건은 같은 지번(가격표 하나로 묶임), 마지막 건은 카카오가 찾지 못하는 지번이다
interface MockDealArea {
  lat: number;
  lng: number;
  prefix: string;
  near: string[];
  far: string[];
}
const MOCK_DEAL_AREAS: MockDealArea[] = [
  {
    lat: 37.4836,
    lng: 126.9472,
    prefix: '서울특별시 관악구 봉천동',
    near: [
      '892-30',
      '892-30',
      '887-9',
      '884-11',
      '893-2',
      '888-1',
      '883-5',
      '872-21',
      '875-3',
      '880-7',
      '886-2',
      '895-4',
      '898-3',
      '900-6',
    ],
    far: ['856-1', '862-5', '1570-1', '1598-3'],
  },
  {
    lat: 37.5003,
    lng: 127.0364,
    prefix: '서울특별시 강남구 역삼동',
    near: [
      '642-7',
      '642-7',
      '648-21',
      '669-4',
      '677-12',
      '718-9',
      '736-21',
      '744-6',
      '648-21',
      '669-4',
      '718-9',
      '736-21',
      '744-6',
      '654-6',
    ],
    far: ['624-3', '635-9', '780-9', '824-11'],
  },
  {
    lat: 37.5519,
    lng: 126.9227,
    prefix: '서울특별시 마포구 서교동',
    near: [
      '363-4',
      '363-4',
      '358-21',
      '407-4',
      '345-7',
      '411-9',
      '376-8',
      '398-5',
      '402-17',
      '358-21',
      '407-4',
      '345-7',
      '411-9',
      '352-9',
    ],
    far: ['330-5', '337-12', '384-3', '330-5'],
  },
];

// 거래 조건 [보증금, 월세, 전용면적, 층, 계약 구분, 계약일]. near, far 지번과 순서대로 짝짓는다
type MockDealTerms = [
  number,
  number,
  number,
  number | null,
  ComparedDeal['contractType'],
  string,
];
const MOCK_NEAR_TERMS: MockDealTerms[] = [
  [1000, 55, 23.1, 3, 'NEW', '2026-08-14'],
  [1000, 58, 23.1, 2, 'RENEWAL', '2026-03-02'],
  [500, 60, 21.4, 4, 'NEW', '2026-10-21'],
  [2000, 52, 25.8, 2, 'RENEWAL', '2026-06-09'],
  [1000, 66, 24.0, 5, 'NEW', '2026-09-30'],
  [300, 68, 22.7, 3, 'NEW', '2026-01-18'],
  [1000, 62, 26.5, null, 'UNKNOWN', '2025-12-11'],
  [500, 57, 20.3, 2, 'NEW', '2026-07-05'],
  [1500, 63, 27.9, 4, 'RENEWAL', '2026-02-26'],
  [1000, 72, 28.2, 6, 'NEW', '2026-11-03'],
  [2000, 55, 24.4, 3, 'NEW', '2026-05-17'],
  [1000, 59, 19.6, 1, 'RENEWAL', '2026-04-08'],
  [500, 64, 23.8, 2, 'NEW', '2026-08-29'],
  [1000, 61, 22.0, 3, 'NEW', '2026-10-02'],
];
const MOCK_FAR_TERMS: MockDealTerms[] = [
  [1000, 54, 22.5, 2, 'NEW', '2026-09-12'],
  [500, 67, 26.1, 4, 'NEW', '2026-06-23'],
  [1000, 70, 27.0, 5, 'RENEWAL', '2026-03-15'],
  [2000, 53, 21.9, 3, 'NEW', '2026-01-07'],
];

function mockDeals(
  check: CheckRequest,
  count: number,
  radius: number,
): ComparedDeal[] {
  const distance = (area: MockDealArea) =>
    (area.lat - check.lat) ** 2 + (area.lng - check.lng) ** 2;
  const area = MOCK_DEAL_AREAS.reduce((nearest, next) =>
    distance(next) < distance(nearest) ? next : nearest,
  );
  const near = area.near.map(
    (jibun, index) => [jibun, MOCK_NEAR_TERMS[index]] as const,
  );
  const far = area.far.map(
    (jibun, index) => [jibun, MOCK_FAR_TERMS[index]] as const,
  );
  // 1km로 넓힌 경우는 500m 안의 거래가 적었으니 500m 거래 몇 건과 1km 거래를 섞는다
  const pool = radius > 500 ? [...far, ...near.slice(2)] : near;
  return pool
    .slice(0, count)
    .map(
      ([
        jibun,
        [
          deposit,
          monthlyRent,
          exclusiveArea,
          floor,
          contractType,
          contractDate,
        ],
      ]) => ({
        address: `${area.prefix} ${jibun}`,
        buildingName: null,
        floor,
        exclusiveArea,
        contractType,
        deposit,
        monthlyRent,
        convertedRent: convertedRent(deposit, monthlyRent, check.buildingType),
        contractDate,
      }),
    );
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
