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

public record CriteriaRequest(
        @NotNull @Valid Workplace workplace,
        @NotNull BuildingType buildingType,
        @NotNull @Size(max = 3) List<@NotNull AmenityType> amenities,
        @NotNull Preset preset,
        @NotNull @Valid Weights weights) {

    public record Workplace(
            @NotBlank @Size(max = 255) String address,
            @Size(max = 100) String buildingName,
            @NotNull @Pattern(regexp = "[0-9]{25}") String bdMgtSn) {
    }

    public record Weights(
            @NotNull @Min(0) @Max(100) Short price,
            @NotNull @Min(0) @Max(100) Short commute,
            @NotNull @Min(0) @Max(100) Short amenity) {
    }
}
