package com.livehere.backend.domain.rent.entity;

/** 국토부 전월세 API 종류. 단독다가구는 지번이 없어 반경 비교에서 뺀다 (12/3 결정). */
public enum RentSourceType {
    APT,
    OFFICETEL,
    ROW_HOUSE
}
