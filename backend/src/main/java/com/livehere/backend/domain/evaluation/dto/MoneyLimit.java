package com.livehere.backend.domain.evaluation.dto;

/**
 * 집 확인에 넣을 수 있는 금액 상한 (만원). 이보다 크면 입력 실수로 보고 400으로 막는다.
 * 프런트(utils/house.ts)도 같은 값으로 막는다.
 */
public final class MoneyLimit {
    // 보증금 100억 원
    public static final long MAX_DEPOSIT = 1_000_000;
    // 월세 1,000만 원
    public static final long MAX_MONTHLY_RENT = 1_000;

    private MoneyLimit() {
    }
}
