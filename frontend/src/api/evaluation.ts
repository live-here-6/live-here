import {
  AMENITY_LABEL,
  AMENITY_RANK_WEIGHTS,
  type AmenityType,
} from '../constants/amenity.ts';
import type { BuildingType } from '../constants/building.ts';
import {
  SCORE_CURVE,
  type ItemScores,
  type Preset,
  type Weights,
} from '../constants/score.ts';
import type { Verdict } from '../constants/verdict.ts';
import type { CheckRequest } from '../pages/check/checkState.ts';
import { convertedRent } from '../utils/house.ts';
import {
  calculateScore,
  curveScore,
  divideRoundHalfUp,
} from '../utils/score.ts';
import { getCriteria, type Workplace } from './criteria.ts';
import { ApiError, request } from './client.ts';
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
  areaMax: number;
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
  // 가장 가까운 시설. 1.5km 안에 없으면 모두 null.
  // 카카오 장소 검색 값이라 화면에 보여 주기만 하고 저장하거나 다른 곳으로 보내지 않는다
  placeName: string | null;
  lat: number | null;
  lng: number | null;
  // 짧은 업종 "도서 > 서점", 주소(도로명 우선), 카카오맵 장소 페이지(place.map.kakao.com만)
  categoryName: string | null;
  address: string | null;
  placeUrl: string | null;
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

// 결과 화면이 총점에 쓰는 항목 점수. 중요도를 바꾸면 이 값으로 다시 계산한다
export function itemScores({
  price,
  commute,
  amenity,
}: TotalEvaluation): ItemScores {
  return {
    price: price.priceScore,
    commute: commute.commuteScore,
    amenity: scoredAmenities(amenity)?.amenityScore ?? null,
  };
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
      exclusiveArea: check.exclusiveArea,
    },
  });
}

// 동네 기준 위치에서 기존 입력 조건으로 주변 거래를 조회한다.
export function getNearbyPrices(check: CheckRequest): Promise<PriceEvaluation> {
  if (USE_MOCK) {
    const price = mockPriceEvaluation(check);
    return mockDelay(
      {
        ...price,
        deals: price.deals.map((deal, index) => ({
          ...deal,
          address: `${check.dongName} 예시 거래 위치 ${Math.floor(index / 2) + 1}`,
        })),
      },
      500,
    );
  }
  const params = new URLSearchParams({
    lat: String(check.lat),
    lng: String(check.lng),
    buildingType: check.buildingType,
    deposit: String(check.deposit),
    monthlyRent: String(check.monthlyRent),
    exclusiveArea: String(check.exclusiveArea),
  });
  return request<PriceEvaluation>(`/api/rent-comparisons?${params}`);
}

// 생활 시설만 조회 GET /api/amenities. C4 대안 동네 리포트가 쓴다 (출퇴근 카카오 경로는 부르지 않는다)
export function getAmenities(
  lat: number,
  lng: number,
  types: AmenityType[],
): Promise<AmenityResponse> {
  if (USE_MOCK) return mockDelay(mockAmenities(types, lat, lng), 500);
  const params = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  if (types.length > 0) params.set('types', types.join(','));
  return request<AmenityResponse>(`/api/amenities?${params}`);
}

// 결과 저장 POST /api/me/evaluations (#105). 행안부 주소와 집 조건, 결과에 적용한 중요도만 보낸다.
// 회사와 시설은 서버가 나의 기준에서 복사한다. 좌표, 점수, 판정은 보내지도 저장하지도 않는다 (카카오 정책)
export interface SaveEvaluationRequest {
  address: string;
  buildingName: string | null;
  bdMgtSn: string;
  buildingType: BuildingType;
  deposit: number;
  monthlyRent: number;
  exclusiveArea: number;
  // 빠진 항목을 다시 나누기 전의 원래 중요도
  appliedWeights: Weights;
  appliedPreset: Preset;
}

// 409 EVALUATION_ALREADY_EXISTS: 같은 집과 같은 기준으로 이미 저장함
// 409 EVALUATION_LIMIT_EXCEEDED: 저장한 집이 100개
export function saveEvaluation(body: SaveEvaluationRequest): Promise<unknown> {
  if (USE_MOCK) return mockSave(body);
  return request<unknown>('/api/me/evaluations', { method: 'POST', body });
}

// 저장한 집 (#105). 저장한 입력과 저장 당시 기준 사본만 있다. 점수와 판정은 없다 (카카오 정책)
export interface SavedHouse {
  address: string;
  buildingName: string | null;
  bdMgtSn: string;
  buildingType: BuildingType;
  deposit: number;
  monthlyRent: number;
  exclusiveArea: number;
}

export interface SavedSummary {
  id: string;
  nickname?: string | null;
  // 서울 시각, 시간대 없는 LocalDateTime (2026-12-04T16:20:00)
  createdAt: string;
  house: SavedHouse;
  // 저장 당시 기준. 목록에서 같은 집을 중요도로 구분할 때도 쓴다
  criteria: {
    workplace: Workplace;
    preset: Preset;
    weights: Weights;
    amenities: AmenityType[];
  };
}

export type SavedEvaluation = SavedSummary;

export interface SavedPage {
  items: SavedSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

// 저장한 집은 100개까지 (EVALUATION_LIMIT_EXCEEDED)
export const SAVED_LIMIT = 100;
// 상한과 같은 개수로 한 번에 다 부른다. 같은 집 묶기가 빠짐없이 되게 (시설은 배치 조회라 쿼리 3번)
export const SAVED_PAGE_SIZE = SAVED_LIMIT;

// 최신 저장순. page는 0부터
export function getSavedEvaluations(page: number): Promise<SavedPage> {
  if (USE_MOCK) return mockDelay(mockSavedPage(page));
  return request<SavedPage>(
    `/api/me/evaluations?page=${page}&size=${SAVED_PAGE_SIZE}`,
  );
}

// 외부 API를 부르지 않아 재평가가 안 될 때도 입력을 보여 줄 수 있다. 없으면 404 EVALUATION_NOT_FOUND
export function getSavedEvaluation(id: string): Promise<SavedEvaluation> {
  if (USE_MOCK) {
    const saved = MOCK_SAVED.get(id);
    return saved ? mockDelay(saved) : Promise.reject(mockNotFound());
  }
  return request<SavedEvaluation>(`/api/me/evaluations/${id}`);
}

// 같은 집 묶음의 별명을 한 번에 바꾼다 (PATCH /api/me/evaluations/nickname).
// 서버가 한 트랜잭션으로 처리해서, 하나라도 없으면 404이고 아무것도 바뀌지 않는다
export function updateSavedNicknames(
  ids: string[],
  nickname: string | null,
): Promise<unknown> {
  if (USE_MOCK) {
    if (ids.some((id) => !MOCK_SAVED.has(id))) {
      return Promise.reject(mockNotFound());
    }
    for (const id of ids) {
      const saved = MOCK_SAVED.get(id)!;
      MOCK_SAVED.set(id, { ...saved, nickname: nickname?.trim() || null });
    }
    return mockDelay(null);
  }
  return request<unknown>('/api/me/evaluations/nickname', {
    method: 'PATCH',
    body: { ids, nickname },
  });
}

// 선택 삭제. 하나라도 없으면 404이고 전부 취소된다
export function deleteSavedEvaluations(ids: string[]): Promise<unknown> {
  if (USE_MOCK) {
    if (ids.some((id) => !MOCK_SAVED.has(id))) {
      return Promise.reject(mockNotFound());
    }
    for (const id of ids) MOCK_SAVED.delete(id);
    return mockDelay(null);
  }
  return request<unknown>(`/api/me/evaluations?ids=${ids.join(',')}`, {
    method: 'DELETE',
  });
}

// 저장 당시 회사, 시설, 중요도와 지금 자료로 다시 평가한다. 결과는 저장하지 않는다 (#108).
// 422 REEVALUATION_ADDRESS_NOT_FOUND: 주소 다시 검색, 503 REEVALUATION_UNAVAILABLE: 잠시 뒤 다시 시도
export function reevaluateSaved(id: string): Promise<TotalEvaluation> {
  if (USE_MOCK) {
    const saved = MOCK_SAVED.get(id);
    if (!saved) return Promise.reject(mockNotFound());
    return mockDelay(mockReevaluation(saved), 900);
  }
  return request<TotalEvaluation>(`/api/me/evaluations/${id}/reevaluate`, {
    method: 'POST',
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
  const areaMin = check.exclusiveArea * 0.8;
  const areaMax = check.exclusiveArea * 1.2;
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
  BANK: 3,
  CAFE: 1,
  COIN_LAUNDRY: 8,
  BATHHOUSE: 14,
  BAKERY: 2,
  ANIMAL_HOSPITAL: 12,
  SIDE_DISH: 6,
  PILATES: 4,
  STUDY_CAFE: 7,
  OLIVE_YOUNG: 5,
  BOOKSTORE: 9,
  POST_OFFICE: 16,
};

function amenityStatus(minutes: number | null): AmenityStatus {
  if (minutes === null || minutes > 15) return 'FAR';
  return minutes > 10 ? 'A_BIT_FAR' : 'SATISFIED';
}

const MOCK_PLACE_OFFSET = [
  [0.0025, 0.002],
  [0.001, -0.004],
  [-0.004, 0.003],
];

function mockAmenities(
  types: AmenityType[],
  lat = 37.4836,
  lng = 126.9475,
): Amenities {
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
      // 봉천동 예시 주소 근처. 다른 주소에서는 지도 밖에 찍힌다
      ...(minutes === null
        ? {
            placeName: null,
            lat: null,
            lng: null,
            categoryName: null,
            address: null,
            placeUrl: null,
          }
        : {
            placeName: `${AMENITY_LABEL[type]} 예시`,
            lat: lat + MOCK_PLACE_OFFSET[index][0],
            lng: lng + MOCK_PLACE_OFFSET[index][1],
            categoryName: AMENITY_LABEL[type],
            address: `예시구 예시로 ${index + 1}`,
            placeUrl: null,
          }),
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

// 같은 요청을 다시 저장하면 409, 100개가 넘으면 409 (서버 규칙 흉내)
const MOCK_SAVED = new Map<string, SavedEvaluation>();

function mockNotFound() {
  return new ApiError(
    404,
    'EVALUATION_NOT_FOUND',
    '저장한 집을 찾을 수 없습니다.',
  );
}

async function mockSave(body: SaveEvaluationRequest): Promise<unknown> {
  const { appliedWeights, appliedPreset, ...house } = body;
  const key = JSON.stringify(body);
  const same = [...MOCK_SAVED.values()].some(
    (saved) =>
      JSON.stringify({
        ...saved.house,
        appliedWeights: saved.criteria.weights,
        appliedPreset: saved.criteria.preset,
      }) === key,
  );
  if (same) {
    throw new ApiError(
      409,
      'EVALUATION_ALREADY_EXISTS',
      '이미 저장한 집입니다.',
    );
  }
  if (MOCK_SAVED.size >= SAVED_LIMIT) {
    throw new ApiError(
      409,
      'EVALUATION_LIMIT_EXCEEDED',
      '저장 개수를 넘었습니다.',
    );
  }
  const criteria = await getCriteria();
  const id = crypto.randomUUID();
  MOCK_SAVED.set(id, {
    id,
    createdAt: new Date().toISOString().slice(0, 19),
    house,
    criteria: {
      workplace: criteria!.workplace,
      preset: appliedPreset,
      weights: appliedWeights,
      amenities: criteria!.amenities,
    },
  });
  return mockDelay({}, 400);
}

function mockSavedPage(page: number): SavedPage {
  // Map은 넣은 순서라 뒤집으면 최신순
  const all = [...MOCK_SAVED.values()].reverse();
  const items = all
    .slice(page * SAVED_PAGE_SIZE, (page + 1) * SAVED_PAGE_SIZE)
    .map(({ id, createdAt, house, nickname, criteria }) => ({
      id,
      createdAt,
      house,
      nickname,
      criteria,
    }));
  return {
    items,
    page,
    size: SAVED_PAGE_SIZE,
    totalElements: all.length,
    totalPages: Math.ceil(all.length / SAVED_PAGE_SIZE),
  };
}

// 저장 당시 기준으로 평가한다. 신림로 59는 자료 부족(E2) 그대로
function mockReevaluation({
  house,
  criteria,
}: SavedEvaluation): TotalEvaluation {
  const price = mockPriceEvaluation({
    lat: 0,
    lng: 0,
    bdMgtSn: house.bdMgtSn,
    locationSource: 'ADDRESS',
    placeName: house.address,
    dongName: '',
    buildingType: house.buildingType,
    deposit: house.deposit,
    monthlyRent: house.monthlyRent,
    exclusiveArea: house.exclusiveArea,
  });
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
