import {
  AMENITY_RANK_WEIGHTS,
  type AmenityType,
} from '../constants/amenity.ts';
import type { AreaBand } from '../constants/area.ts';
import type { BuildingType } from '../constants/building.ts';
import { SCORE_CURVE, type Preset, type Weights } from '../constants/score.ts';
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

// 결과 저장 POST /api/me/evaluations (#105). 행안부 주소와 집 조건, 결과에 적용한 중요도만 보낸다.
// 회사와 시설은 서버가 나의 기준에서 복사한다. 좌표, 점수, 판정은 보내지도 저장하지도 않는다 (카카오 정책)
export interface SaveEvaluationRequest {
  address: string;
  buildingName: string | null;
  bdMgtSn: string;
  buildingType: BuildingType;
  deposit: number;
  monthlyRent: number;
  // 둘 중 하나만 보낸다
  exclusiveArea: number | null;
  areaBand: AreaBand | null;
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
  exclusiveArea: number | null;
  areaBand: AreaBand | null;
}

export interface SavedSummary {
  id: string;
  // 서울 시각, 시간대 없는 LocalDateTime (2026-12-04T16:20:00)
  createdAt: string;
  house: SavedHouse;
}

export interface SavedEvaluation extends SavedSummary {
  criteria: {
    workplace: Workplace;
    preset: Preset;
    weights: Weights;
    amenities: AmenityType[];
  };
}

export interface SavedPage {
  items: SavedSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

// 저장한 집은 100개까지 (EVALUATION_LIMIT_EXCEEDED)
export const SAVED_LIMIT = 100;
export const SAVED_PAGE_SIZE = 10;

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
    .map(({ id, createdAt, house }) => ({ id, createdAt, house }));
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
    areaBand: house.areaBand,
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
