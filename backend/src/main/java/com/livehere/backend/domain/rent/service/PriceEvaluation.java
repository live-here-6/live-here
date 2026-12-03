package com.livehere.backend.domain.rent.service;

import java.math.BigDecimal;
import java.util.List;

/**
 * 가격 평가 결과. 금액은 만원. 집 좌표(내비DB 건물중심점 포함)는 넣지 않는다 (보안각서).
 *
 * @param priceScore          0~100, 자료 부족이면 null (가격 항목 빼고 재가중)
 * @param medianConvertedRent 보통 가격 = 비교 거래 "월세로 치면" 중앙값, 자료 부족이면 null
 * @param inputConvertedRent  입력한 집의 "월세로 치면"
 * @param diffRate            보통 가격보다 비싼 정도(%, 소수 한 자리). 자료 부족이면 null
 * @param radiusMeters        실제로 쓴 반경 500 또는 1000 (자료 부족이면 1000)
 * @param areaMax             LARGE 구간이면 null (위로 제한 없음)
 * @param deals               비교 거래 (최근 계약 순). 자료 부족이어도 찾은 거래는 담는다
 */
public record PriceEvaluation(Integer priceScore, Double medianConvertedRent, double inputConvertedRent,
        BigDecimal diffRate, int dealCount, int radiusMeters, BigDecimal areaMin, BigDecimal areaMax,
        List<ComparedDeal> deals) {
}
