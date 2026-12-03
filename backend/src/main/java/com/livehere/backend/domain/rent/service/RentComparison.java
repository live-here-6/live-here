package com.livehere.backend.domain.rent.service;

/**
 * 반경 시세 비교 결과. 건수가 모자라면 medianConvertedRent는 null ("자료 부족" → 가격 항목 빼고 재가중).
 *
 * @param radiusMeters        실제로 쓴 반경 (500, 넓혔으면 1000)
 * @param dealCount           그 반경의 거래 수
 * @param medianConvertedRent "월세로 치면" 중앙값 (만원)
 */
public record RentComparison(int radiusMeters, int dealCount, Double medianConvertedRent) {

    public boolean enough() {
        return medianConvertedRent != null;
    }
}
