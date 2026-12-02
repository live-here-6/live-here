package com.livehere.backend.global.common.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum AmenityType {
    CONVENIENCE_STORE,
    MART,
    DAISO,
    HOSPITAL,
    PHARMACY,
    PARK,
    GYM,
    LIBRARY,
    SUBWAY;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static AmenityType fromValue(String value) {
        return valueOf(value);
    }
}
