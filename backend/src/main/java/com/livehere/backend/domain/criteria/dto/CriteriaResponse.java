package com.livehere.backend.domain.criteria.dto;

import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import java.util.List;
import io.swagger.v3.oas.annotations.media.Schema;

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

    @Schema(name = "CriteriaResponseWorkplace", description = "행안부에서 선택한 회사 주소·건물번호. 좌표는 저장하지 않음")
    public record Workplace(String address, String buildingName, String bdMgtSn) {
    }

    @Schema(name = "CriteriaResponseWeights", description = "원래 사용자 비중: 각 0~100, 5의 배수, 합 100. 시설 미선택은 amenity=0")
    public record Weights(Short price, Short commute, Short amenity) {
    }
}
