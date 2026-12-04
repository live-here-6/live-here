package com.livehere.backend.domain.commute.service;

import io.swagger.v3.oas.annotations.media.Schema;

/** 출퇴근 결과. 경로가 없으면 모든 값이 null → 출퇴근 빼고 재가중 */
public record Commute(
        @Schema(description = "걷기 포함 전체 시간, 분. 미평가 null", nullable = true) Integer totalMinutes,
        @Schema(description = "전체 거리에서 탑승 거리를 제외해 분당 80m로 계산한 표시용 도보 분", nullable = true) Integer walkMinutes,
        @Schema(description = "환승 횟수", nullable = true) Integer transferCount,
        @Schema(description = "점수 0~100. 미평가 null", nullable = true) Integer commuteScore) {

    static final Commute NOT_FOUND = new Commute(null, null, null, null);
}
