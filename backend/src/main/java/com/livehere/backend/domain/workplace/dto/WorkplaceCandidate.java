package com.livehere.backend.domain.workplace.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/** 나의 기준 회사 위치로 저장하는 행안부 주소 (PUT /api/me/criteria workplace와 같은 모양) */
public record WorkplaceCandidate(
        @Schema(description = "선택한 행안부 도로명주소") String address,
        @Schema(description = "건물명. 없는 경우 null", nullable = true) String buildingName,
        @Schema(description = "건물관리번호, 숫자 25자리") String bdMgtSn,
        @Schema(description = "같은 건물의 행안부 지번주소. 카카오가 도로명으로 위치를 못 찾을 때(예: 군자역5호선승강장 1) "
                + "프론트가 이 주소로 다시 찾는다. 없는 경우 null", nullable = true) String jibunAddress) {
}
