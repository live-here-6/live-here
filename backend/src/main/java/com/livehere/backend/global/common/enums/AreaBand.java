package com.livehere.backend.global.common.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum AreaBand {
    SMALL,
    MEDIUM,
    LARGE;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static AreaBand fromValue(String value) {
        return valueOf(value);
    }
}
