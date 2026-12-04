package com.livehere.backend.domain.commute.service;

/** 출퇴근 결과. 경로가 없으면 모든 값이 null → 출퇴근 빼고 재가중 */
public record Commute(Integer totalMinutes, Integer walkMinutes, Integer transferCount, Integer commuteScore) {

    static final Commute NOT_FOUND = new Commute(null, null, null, null);
}
