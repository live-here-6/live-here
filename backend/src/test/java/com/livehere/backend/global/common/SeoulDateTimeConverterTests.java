package com.livehere.backend.global.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

class SeoulDateTimeConverterTests {

    private final SeoulDateTimeConverter converter = new SeoulDateTimeConverter();

    @Test
    void convertSeoulLocalTimeToOffsetTime() {
        assertThat(converter.convertToDatabaseColumn(LocalDateTime.parse("2026-12-02T14:30:00")))
                .isEqualTo(OffsetDateTime.parse("2026-12-02T14:30:00+09:00"));
    }

    @Test
    void normalizeDifferentOffsetsToSameSeoulTime() {
        var expected = LocalDateTime.parse("2026-12-02T14:30:00");
        assertThat(converter.convertToEntityAttribute(OffsetDateTime.parse("2026-12-02T05:30:00Z")))
                .isEqualTo(expected);
        assertThat(converter.convertToEntityAttribute(OffsetDateTime.parse("2026-12-02T00:30:00-05:00")))
                .isEqualTo(expected);
    }

    @Test
    void preserveNullValues() {
        assertThat(converter.convertToDatabaseColumn(null)).isNull();
        assertThat(converter.convertToEntityAttribute(null)).isNull();
    }
}
