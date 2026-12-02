package com.livehere.backend.global.common.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum BuildingType {
    VILLA,
    OFFICETEL,
    APARTMENT;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static BuildingType fromValue(String value) {
        return valueOf(value);
    }
}
