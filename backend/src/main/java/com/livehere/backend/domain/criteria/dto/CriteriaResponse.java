package com.livehere.backend.domain.criteria.dto;

import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import java.util.List;

public record CriteriaResponse(
        Workplace workplace,
        BuildingType buildingType,
        List<AmenityType> amenities,
        Preset preset,
        Weights weights) {

    public static CriteriaResponse from(UserCriteria criteria) {
        return new CriteriaResponse(
                new Workplace(criteria.getWorkplaceAddress(), criteria.getWorkplaceBuildingName(),
                        criteria.getWorkplaceBuildingManagementNo()),
                criteria.getBuildingType(), criteria.getAmenities(), criteria.getPreset(),
                new Weights(criteria.getWeightPrice(), criteria.getWeightCommute(), criteria.getWeightAmenity()));
    }

    public record Workplace(String address, String buildingName, String bdMgtSn) {
    }

    public record Weights(Short price, Short commute, Short amenity) {
    }
}
