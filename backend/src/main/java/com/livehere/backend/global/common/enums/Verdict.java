package com.livehere.backend.global.common.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum Verdict {
    GOOD,
    MAYBE,
    PASS;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static Verdict fromValue(String value) {
        return valueOf(value);
    }
}
