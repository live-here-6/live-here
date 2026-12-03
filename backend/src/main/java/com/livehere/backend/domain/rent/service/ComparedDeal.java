package com.livehere.backend.domain.rent.service;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 비교에 쓴 실거래 한 건 (국토부 원본). 좌표는 내비DB 값이라 넣지 않는다 (보안각서: 화면 표시 금지).
 * 지도 점은 프론트가 address를 카카오로 그때그때 좌표로 바꿔 그린다 (저장 안 함).
 *
 * @param address       지번 주소 (예: 서울특별시 관악구 봉천동 123-45)
 * @param contractType  NEW / RENEWAL / UNKNOWN
 * @param convertedRent 이 거래의 "월세로 치면" (만원, 반올림 전 값. 화면은 소수 한 자리로 표시)
 */
public record ComparedDeal(String address, String buildingName, Integer floor, BigDecimal exclusiveArea,
        String contractType, int deposit, int monthlyRent, double convertedRent, LocalDate contractDate) {
}
