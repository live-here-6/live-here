package com.livehere.backend.domain.amenity.dto;

import com.livehere.backend.global.common.enums.AmenityType;
import java.util.List;

public record AmenityResponse(Integer amenityScore, Integer satisfiedCount, Integer totalCount, List<Item> items) {
    public record Item(int rank, AmenityType type, Integer nearestWalkMinutes,
            Status status, int countWithin500m, int score) {
    }

    public enum Status {
        SATISFIED, A_BIT_FAR, FAR
    }
}
