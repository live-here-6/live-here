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
    SUBWAY,
    BANK,
    CAFE,
    COIN_LAUNDRY,
    BATHHOUSE,
    BAKERY,
    ANIMAL_HOSPITAL,
    SIDE_DISH,
    PILATES,
    STUDY_CAFE,
    OLIVE_YOUNG,
    BOOKSTORE,
    POST_OFFICE;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static AmenityType fromValue(String value) {
        return valueOf(value);
    }
}
