package com.livehere.backend.domain.rent.service;

/**
 * 법정동 하나의 시세 요약 (동네 추천용). 대표점은 그 동 거래 지번 좌표(내비DB)의 평균이라
 * 서버 안에서 거리 계산에만 쓰고 응답, 로그, 외부 API로 내보내지 않는다 (보안각서).
 *
 * @param medianConvertedRent 같은 집 종류, 같은 면적 조건, 최근 1년 거래의 "월세로 치면" 중앙값(만원)
 */
public record DongRent(String bjdCode, String sggName, String dongName, int dealCount,
        double medianConvertedRent, double centerLat, double centerLng) {
}
