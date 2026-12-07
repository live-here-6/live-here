package com.livehere.backend.domain.criteria.dto;

import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.common.enums.Preset;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import io.swagger.v3.oas.annotations.media.Schema;

public record CriteriaRequest(
        @NotNull @Valid Workplace workplace,
        @NotNull BuildingType buildingType,
        @NotNull @Size(max = 3) List<@NotNull AmenityType> amenities,
        @NotNull Preset preset,
        @NotNull @Valid Weights weights) {

    @Schema(name = "CriteriaRequestWorkplace", description = "행안부에서 선택한 회사 주소·건물번호. 좌표는 저장하지 않음")
    public record Workplace(
            @NotBlank @Size(max = 255) String address,
            @Size(max = 100) String buildingName,
            @NotNull @Pattern(regexp = "[0-9]{25}") String bdMgtSn) {
    }

    @Schema(name = "CriteriaRequestWeights", description = "원래 사용자 비중: 각 0~100, 5의 배수, 합 100. 시설 미선택은 amenity=0")
    public record Weights(
            @NotNull @Min(0) @Max(100) Short price,
            @NotNull @Min(0) @Max(100) Short commute,
            @NotNull @Min(0) @Max(100) Short amenity) {
    }
}
