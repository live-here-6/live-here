package com.livehere.backend.domain.amenity.dto;

import com.livehere.backend.global.common.enums.AmenityType;
import java.util.List;
import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "429이면 네 필드 모두 null. 미선택은 점수 null, 개수 0, items 빈 배열. 정상 시설 없음은 0점")
public record AmenityResponse(
        @Schema(description = "선택 순위 비중을 반영한 생활 점수", nullable = true) Integer amenityScore,
        @Schema(description = "도보 추정 10분 이내인 선택 시설 종류 수", nullable = true) Integer satisfiedCount,
        @Schema(description = "선택한 시설 종류 수(0~3)", nullable = true) Integer totalCount,
        @Schema(description = "선택 순위순 시설 결과", nullable = true) List<Item> items) {
    public record Item(int rank, AmenityType type, Integer nearestWalkMinutes,
            Status status,
            @Schema(description = "500m 내 개수. 참고용이며 점수에 미반영") int countWithin500m,
            @Schema(description = "시설 점수. 1.5km 내 시설이 없으면 0") int score,
            @Schema(description = "가장 가까운 시설 이름. 지도 표시 전용, 저장 금지. 1.5km 내 없으면 null", nullable = true) String placeName,
            @Schema(description = "가장 가까운 시설 위도. 지도 표시 전용, 저장 금지", nullable = true) Double lat,
            @Schema(description = "가장 가까운 시설 경도. 지도 표시 전용, 저장 금지", nullable = true) Double lng,
            @Schema(description = "가장 가까운 시설 업종(카카오 분류 마지막 두 단계, 예: \"도서 > 서점\"). 지도 표시 전용, 저장 금지", nullable = true) String categoryName,
            @Schema(description = "가장 가까운 시설 주소(도로명 우선, 없으면 지번). 지도 표시 전용, 저장 금지", nullable = true) String address,
            @Schema(description = "카카오맵 장소 페이지 링크(place.map.kakao.com만). 지도 표시 전용, 저장 금지", nullable = true) String placeUrl) {
    }

    public enum Status {
        SATISFIED, A_BIT_FAR, FAR
    }
}
