package com.livehere.backend.global.common.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum LocationSource {
    ADDRESS,
    BUILDING,
    PIN;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static LocationSource fromValue(String value) {
        return valueOf(value);
    }
}
