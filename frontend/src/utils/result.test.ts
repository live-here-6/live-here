import type { AmenityItem, PriceEvaluation } from '../api/evaluation.ts';
import { SCORE_CURVE } from '../constants/score.ts';
import type { CheckRequest } from '../pages/check/checkState.ts';
import {
  amenityBasis,
  commuteDetail,
  commuteLine,
  commuteTarget,
  amenityTitle,
  areaRangeText,
  curvePosition,
  formatRadius,
  placeBasis,
  placeTitle,
  priceBasis,
  priceTitle,
  radiusTag,
  reasonLine,
  scoreTone,
  usedWeights,
  walkText,
  weightsText,
} from './result.ts';

const check: CheckRequest = {
  lat: 37.4812,
  lng: 126.9416,
  bdMgtSn: null,
  locationSource: 'ADDRESS',
  placeName: '봉천동 123-45',
  dongName: '봉천동',
  buildingType: 'VILLA',
  deposit: 1000,
  monthlyRent: 61,
  exclusiveArea: 24,
};

const price: PriceEvaluation = {
  priceScore: 56,
  medianConvertedRent: 60,
  inputConvertedRent: 64.8,
  diffRate: 8.1,
  dealCount: 14,
  radiusMeters: 500,
  areaMin: 19.2,
  areaMax: 28.8,
  deals: [],
};

const item = (
  type: AmenityItem['type'],
  minutes: number | null,
  status: AmenityItem['status'],
): AmenityItem => ({
  rank: 1,
  type,
  nearestWalkMinutes: minutes,
  status,
  countWithin500m: 0,
  score: 0,
  placeName: null,
  lat: null,
  lng: null,
  categoryName: null,
  address: null,
  placeUrl: null,
});

describe('결과 제목과 근거 (시안 B3, B3A, B3R)', () => {
  it('제목은 동, 건물 종류, 면적', () => {
    expect(placeTitle(check)).toBe('봉천동 빌라 24㎡');
  });

  it('핀으로 정했으면 찍은 위치 기준 (FR-IN-11)', () => {
    expect(placeBasis(check)).toBe('봉천동 123-45 기준');
    expect(placeBasis({ ...check, locationSource: 'PIN' })).toBe(
      '찍은 위치 기준 (봉천동 일대)',
    );
  });

  it('가격 카드 근거는 실제로 비교한 범위와 건수', () => {
    expect(priceBasis(price, 'VILLA')).toBe(
      '최근 1년, 반경 500m, 전용 19~29㎡ 빌라 14건',
    );
    const wide = { ...price, radiusMeters: 1000, dealCount: 9 };
    expect(priceBasis(wide, 'VILLA')).toBe(
      '500m 안 거래가 적어 1km까지 넓혀 9건과 비교',
    );
    expect(radiusTag(wide)).toBe('1km로 넓힘');
    expect(radiusTag(price)).toBeUndefined();
    expect(areaRangeText({ ...price, areaMin: 19.2, areaMax: 28.8 })).toBe(
      '전용 19~29㎡',
    );
    expect(formatRadius(1000)).toBe('1km');
  });

  it('가격 차이는 반올림한 % 로 말한다', () => {
    expect(priceTitle(8.1)).toBe('주변보다 8% 높아요');
    expect(priceTitle(-4.9)).toBe('주변보다 5% 낮아요');
    expect(priceTitle(0.4)).toBe('주변과 비슷해요');
  });
});

describe('생활 시설 문구 (조사는 받침에 맞춘다)', () => {
  const items = [
    item('SUBWAY', 4, 'SATISFIED'),
    item('MART', 7, 'SATISFIED'),
    item('PARK', 13, 'A_BIT_FAR'),
  ];

  it('가까운 시설을 묶어 말한다', () => {
    expect(amenityTitle(items)).toBe('역과 마트가 가까워요');
    expect(amenityTitle([item('MART', 3, 'SATISFIED')])).toBe(
      '마트가 가까워요',
    );
    expect(amenityTitle([item('PARK', 20, 'FAR')])).toBe(
      '고른 시설이 조금 멀어요',
    );
  });

  it('먼 시설은 몇 분인지와 함께 따로 말한다', () => {
    expect(amenityBasis(items)).toBe(
      '역 4분, 마트 7분. 공원은 13분이라 조금 멀어요',
    );
    expect(
      amenityBasis([item('DAISO', 18, 'FAR'), item('LIBRARY', null, 'FAR')]),
    ).toBe('다이소는 18분이라 멀어요. 도서관은 근처에 없어요');
  });

  it('1분이 안 되면 0분 대신 1분 이내', () => {
    expect(amenityBasis([item('SUBWAY', 0, 'SATISFIED')])).toBe('역 1분 이내');
    expect(walkText(0)).toBe('1분 이내');
    expect(walkText(3)).toBe('3분');
  });
});

describe('이유 한 줄 (FR-RE-02)', () => {
  it('가장 좋은 항목과 가장 아쉬운 항목', () => {
    expect(reasonLine({ price: 56, commute: 79, amenity: 83 })).toBe(
      '생활은 편리하지만 가격은 고민돼요',
    );
    expect(reasonLine({ price: 56, commute: 79, amenity: null })).toBe(
      '출퇴근은 괜찮지만 가격은 고민돼요',
    );
  });

  it('모두 좋거나 모두 아쉬우면 한마디로', () => {
    expect(reasonLine({ price: 90, commute: 80, amenity: 75 })).toBe(
      '전반적으로 괜찮은 조건이에요',
    );
    expect(reasonLine({ price: 40, commute: 50, amenity: 30 })).toBe(
      '전반적으로 고민되는 조건이에요',
    );
    expect(reasonLine({ price: null, commute: null, amenity: null })).toBe(
      null,
    );
  });
});

describe('계산에 들어간 비중 (빠진 항목은 남은 비중으로)', () => {
  const weights = { price: 40, commute: 35, amenity: 25 };

  it('빠진 항목이 없으면 그대로', () => {
    expect(
      weightsText(
        usedWeights({ price: 56, commute: 79, amenity: 83 }, weights),
      ),
    ).toBe('가격 40%, 출퇴근 35%, 생활 25%');
  });

  it('시설 미선택(B3N): 가격 53%, 출퇴근 47%', () => {
    expect(
      weightsText(
        usedWeights({ price: 56, commute: 79, amenity: null }, weights),
      ),
    ).toBe('가격 53%, 출퇴근 47%');
  });

  it('자료 부족(E2): 출퇴근 58%, 생활 42%', () => {
    expect(
      weightsText(
        usedWeights({ price: null, commute: 79, amenity: 83 }, weights),
      ),
    ).toBe('출퇴근 58%, 생활 42%');
  });
});

describe('점수 글자 색과 기준 그래프 위치', () => {
  it('80점 이상 진하게, 60점 이상 중간, 그 밑은 옅게', () => {
    expect(scoreTone(83)).toBe('high');
    expect(scoreTone(79)).toBe('mid');
    expect(scoreTone(56)).toBe('low');
  });

  it('기준점은 같은 간격, 사이 값은 그 사이 비율', () => {
    expect(curvePosition(SCORE_CURVE.price, -10)).toBe(0);
    expect(curvePosition(SCORE_CURVE.price, 0)).toBe(0.25);
    expect(curvePosition(SCORE_CURVE.price, 5)).toBe(0.375);
    expect(curvePosition(SCORE_CURVE.price, 40)).toBe(1);
    expect(curvePosition(SCORE_CURVE.facility, 1)).toBe(0);
  });
});

describe('commuteDetail', () => {
  it('환승 횟수에 맞춰 조사를 붙이고, 환승이 없으면 따로 말한다', () => {
    expect(commuteDetail(9, 1)).toBe('걷는 시간 9분, 환승 1회가 포함돼요.');
    expect(commuteDetail(12, 0)).toBe(
      '걷는 시간 12분이 포함되고, 환승은 없어요.',
    );
  });
});

describe('commuteLine, commuteTarget', () => {
  it('회사 이름 대신 "회사까지"로 쓰고, 카드 제목은 건물 이름이 없을 때만 "회사"로', () => {
    expect(commuteLine(38)).toBe('회사까지 38분');
    expect(commuteLine(null)).toBeNull();
    expect(commuteTarget({ buildingName: '강남역' })).toBe('강남역');
    expect(commuteTarget({ buildingName: null })).toBe('회사');
  });
});
