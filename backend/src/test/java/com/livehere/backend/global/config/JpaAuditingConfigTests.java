package com.livehere.backend.global.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.global.common.SeoulDateTimeConverter;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

class JpaAuditingConfigTests {

    @Test
    void provideCurrentSeoulLocalDateTime() {
        var before = LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE);
        var actual = new JpaAuditingConfig().auditingDateTimeProvider().getNow().orElseThrow();
        var after = LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE);

        assertThat(actual).isInstanceOf(LocalDateTime.class);
        assertThat((LocalDateTime) actual).isBetween(before, after);
    }
}
