import type { Workplace } from '../api/criteria.ts';
import type {
  AmenityItem,
  Amenities,
  Commute,
  ComparedDeal,
  PriceEvaluation,
} from '../api/evaluation.ts';
import { SCORE_CURVE } from '../constants/score.ts';
import { convertedRent } from '../utils/house.ts';
import { curveScore } from '../utils/score.ts';

// 샘플(/sample) 주변 거래 지도의 예시 값. 실제 거래가 아니고, 카카오 주소 검색도 부르지 않는다.
// 지도 가운데만 실제 동네(봉천동 근처)라 지도 위에 실제 길이 보인다
export const SAMPLE_CENTER = { lat: 37.4836, lng: 126.9472 };

// [주소, 위도 차이, 경도 차이, 보증금, 월세, 전용면적, 층, 계약, 계약일]. 모두 반경 500m 안
const DEALS: [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  ComparedDeal['contractType'],
  string,
][] = [
  ['예시동 1-1', 0.0012, 0.0008, 1000, 60, 23.1, 3, 'NEW', '2026-10-14'],
  ['예시동 1-1', 0.0012, 0.0008, 500, 68, 22.8, 2, 'RENEWAL', '2026-06-02'],
  ['예시동 2-4', -0.0015, 0.0021, 1000, 67, 25.4, 4, 'NEW', '2026-09-21'],
  ['예시동 3-7', 0.0026, -0.0013, 2000, 58, 24.0, 2, 'NEW', '2026-08-30'],
  ['예시동 5-2', -0.0024, -0.0019, 500, 72, 20.5, 1, 'UNKNOWN', '2026-07-11'],
  ['예시동 6-9', 0.0005, 0.0034, 1000, 70, 27.9, 5, 'NEW', '2026-11-03'],
  ['예시동 8-3', -0.0031, 0.0006, 3000, 55, 26.2, 3, 'RENEWAL', '2026-05-19'],
  ['예시동 9-1', 0.0033, 0.0027, 1000, 68, 21.7, 2, 'NEW', '2026-04-08'],
  ['예시동 11-5', -0.0008, -0.0036, 500, 75, 28.4, 4, 'NEW', '2026-03-25'],
  ['예시동 12-8', 0.0019, -0.0031, 1000, 66, 19.8, 1, 'NEW', '2026-02-16'],
  ['예시동 14-2', -0.0036, 0.0029, 2000, 64, 23.6, 3, 'RENEWAL', '2026-01-07'],
  ['예시동 15-6', 0.0038, 0.0002, 1000, 69, 24.9, 6, 'NEW', '2025-12-20'],
];

const deals: ComparedDeal[] = DEALS.map(
  ([
    address,
    ,
    ,
    deposit,
    monthlyRent,
    exclusiveArea,
    floor,
    contractType,
    contractDate,
  ]) => ({
    address,
    buildingName: null,
    floor,
    exclusiveArea,
    contractType,
    deposit,
    monthlyRent,
    convertedRent: convertedRent(deposit, monthlyRent, 'VILLA'),
    contractDate,
  }),
);

// 샘플 가격 카드와 같은 값 (월세로 치면 65만원, 보통 가격 71만원, 8% 낮음, 12건)
export const SAMPLE_PRICE: PriceEvaluation = {
  priceScore: 96,
  medianConvertedRent: 71,
  inputConvertedRent: 65,
  diffRate: -8,
  dealCount: deals.length,
  radiusMeters: 500,
  areaMin: 19,
  areaMax: 29,
  deals,
};

const COORDS = new Map(
  DEALS.map(([address, dLat, dLng]) => [
    address,
    { lat: SAMPLE_CENTER.lat + dLat, lng: SAMPLE_CENTER.lng + dLng },
  ]),
);

export const sampleGeocode = (address: string) =>
  Promise.resolve(COORDS.get(address) ?? null);

// 샘플 지도의 예시 1~3순위 시설. 이름과 주소는 가상이고, 카카오맵 링크는 없다.
// 1·2순위는 내 집과 겹치게 두어 비켜 놓은 모습(점선), 3순위는 제자리 모습(꼬리)이 보인다.
// 가상 위치라 실제 지도의 역·가게와 헷갈리지 않게, 지도에 자주 표시되는 지하철역, 편의점, 카페는 쓰지 않는다
export const SAMPLE_PLACES: AmenityItem[] = (
  [
    [
      'COIN_LAUNDRY',
      '예시빨래방',
      '가정,생활 > 세탁소 > 셀프빨래방',
      -0.0002,
      0.0002,
      1,
    ],
    ['GYM', '예시헬스장', '스포츠,레저 > 헬스클럽', 0.0009, -0.0015, 3],
    ['BOOKSTORE', '예시문고 예시점', '도서 > 서점', -0.0038, -0.0005, 6],
  ] as const
).map(([type, placeName, categoryName, dLat, dLng, minutes], index) => ({
  rank: index + 1,
  type,
  nearestWalkMinutes: minutes,
  status: 'SATISFIED',
  countWithin500m: 1,
  // 시설 점수 기준표 값: 3분 이하 100점, 6분 87점 (3분 100점과 10분 70점 사이)
  score: curveScore(SCORE_CURVE.facility, minutes),
  placeName,
  lat: SAMPLE_CENTER.lat + dLat,
  lng: SAMPLE_CENTER.lng + dLng,
  categoryName,
  address: `예시구 예시로 ${index + 1}`,
  placeUrl: null,
}));

// 샘플 결과의 생활 시설 평가. 1~3순위 반영 50%, 30%, 20%: 100 × 50% + 100 × 30% + 87 × 20% = 97.4 → 97점
export const SAMPLE_AMENITIES: Amenities = {
  amenityScore: 97,
  satisfiedCount: 3,
  totalCount: 3,
  items: SAMPLE_PLACES,
};

// 샘플 결과의 출퇴근. 45분이면 기준표 70점
export const SAMPLE_COMMUTE: Commute = {
  totalMinutes: 45,
  walkMinutes: 9,
  transferCount: 1,
  commuteScore: 70,
};

// 샘플 회사. 가상 이름이라 실제 장소와 헷갈리지 않는다
export const SAMPLE_WORKPLACE: Workplace = {
  address: '예시구 예시로 100',
  buildingName: '회사 예시역',
  bdMgtSn: '0000000000000000000000000',
};
