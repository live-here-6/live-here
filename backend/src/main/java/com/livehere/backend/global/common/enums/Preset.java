package com.livehere.backend.global.common.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum Preset {
    BALANCED,
    VALUE,
    COMMUTE,
    LIFE,
    CUSTOM;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static Preset fromValue(String value) {
        return valueOf(value);
    }
}
