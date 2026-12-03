package com.livehere.backend.domain.rent.service;

import java.math.BigDecimal;
import java.util.List;

/**
 * 반경 시세 비교 결과. 건수가 모자라면 medianConvertedRent는 null ("자료 부족" → 가격 항목 빼고 재가중).
 *
 * @param radiusMeters        실제로 쓴 반경 (500, 넓혔으면 1000)
 * @param areaMin             비교한 전용면적 하한 ㎡
 * @param areaMax             비교한 전용면적 상한 ㎡, LARGE 구간이면 null (위로 제한 없음)
 * @param deals               그 반경의 비교 거래 (최근 계약 순)
 * @param medianConvertedRent "월세로 치면" 중앙값 (만원)
 */
public record RentComparison(int radiusMeters, BigDecimal areaMin, BigDecimal areaMax, List<ComparedDeal> deals,
        Double medianConvertedRent) {

    public int dealCount() {
        return deals.size();
    }

    public boolean enough() {
        return medianConvertedRent != null;
    }
}
