package com.livehere.backend.domain.amenity.dto;

import com.livehere.backend.global.common.enums.AmenityType;
import java.util.List;

public record AmenityRequest(Double lat, Double lng, List<AmenityType> types) {
}
