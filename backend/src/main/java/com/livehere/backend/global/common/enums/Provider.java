package com.livehere.backend.global.common.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum Provider {
    KAKAO,
    GOOGLE;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static Provider fromValue(String value) {
        return valueOf(value);
    }
}
