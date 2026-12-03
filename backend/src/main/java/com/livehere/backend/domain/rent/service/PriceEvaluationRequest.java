package com.livehere.backend.domain.rent.service;

import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import java.math.BigDecimal;

/**
 * 가격 평가 입력. 좌표는 메모리에서만 쓰고 저장, 로그하지 않는다.
 *
 * @param lat           집 기준점 위도 (카카오 좌표 또는 핀). bdMgtSn이 내비DB에 있으면 쓰지 않는다
 * @param lng           집 기준점 경도
 * @param bdMgtSn       행안부 주소검색 건물관리번호 25자리. 핀 평가면 null
 * @param exclusiveArea 전용면적 ㎡ (10~85). areaBand와 정확히 하나만
 * @param deposit       보증금 만원 (0 이상)
 * @param monthlyRent   월세 만원 (0 이상)
 */
public record PriceEvaluationRequest(double lat, double lng, String bdMgtSn, BuildingType buildingType,
        BigDecimal exclusiveArea, AreaBand areaBand, int deposit, int monthlyRent) {
}
