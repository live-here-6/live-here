package com.livehere.backend.global.common;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;

@Converter
public class SeoulDateTimeConverter implements AttributeConverter<LocalDateTime, OffsetDateTime> {

    public static final ZoneId SEOUL_ZONE = ZoneId.of("Asia/Seoul");

    @Override
    public OffsetDateTime convertToDatabaseColumn(LocalDateTime attribute) {
        return attribute == null ? null : attribute.atZone(SEOUL_ZONE).toOffsetDateTime();
    }

    @Override
    public LocalDateTime convertToEntityAttribute(OffsetDateTime dbData) {
        return dbData == null ? null : dbData.atZoneSameInstant(SEOUL_ZONE).toLocalDateTime();
    }
}
