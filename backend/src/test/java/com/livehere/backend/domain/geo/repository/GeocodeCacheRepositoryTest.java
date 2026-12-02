package com.livehere.backend.domain.geo.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.livehere.backend.domain.geo.entity.GeocodeCache;
import com.livehere.backend.global.config.JpaAuditingConfig;
import jakarta.persistence.EntityManager;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class GeocodeCacheRepositoryTest {

    private final GeocodeCacheRepository repository;
    private final EntityManager entityManager;
    private final JdbcTemplate jdbcTemplate;

    GeocodeCacheRepositoryTest(GeocodeCacheRepository repository,
            EntityManager entityManager, JdbcTemplate jdbcTemplate) {
        this.repository = repository;
        this.entityManager = entityManager;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Test
    void saveAndFindCoordinatesByAddressKey() {
        var saved = repository.saveAndFlush(cache("서울특별시 테스트구 테스트동 10", 37.5, 127.0));
        entityManager.clear();

        var found = repository.findByAddressKey(saved.getAddressKey()).orElseThrow();

        assertThat(found.getId()).isEqualTo(saved.getId());
        assertThat(found.getLat()).isEqualTo(37.5);
        assertThat(found.getLng()).isEqualTo(127.0);
        // PostgreSQL timestamptz stores microseconds; Java LocalDateTime has nanoseconds.
        assertThat(found.getCreatedAt()).isNotNull()
                .isCloseTo(saved.getCreatedAt(), within(1, ChronoUnit.MICROS));
        assertThat(repository.findByAddressKey("저장하지 않은 주소")).isEmpty();
    }

    @Test
    void rejectDuplicateAddressKey() {
        repository.saveAndFlush(cache("같은 주소", 37.5, 127.0));

        assertThatThrownBy(() -> repository.saveAndFlush(cache("같은 주소", 37.6, 127.1)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"address_key", "lat", "lng"})
    void rejectNullRequiredValueInDatabase(String missingColumn) {
        String addressKey = missingColumn.equals("address_key") ? null : "필수값 확인 주소";
        Double lat = missingColumn.equals("lat") ? null : 37.5;
        Double lng = missingColumn.equals("lng") ? null : 127.0;

        assertThatThrownBy(() -> jdbcTemplate.update("""
                INSERT INTO geocode_caches (address_key, lat, lng, created_at)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP)
                """, addressKey, lat, lng))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private GeocodeCache cache(String addressKey, Double lat, Double lng) {
        return GeocodeCache.builder().addressKey(addressKey).lat(lat).lng(lng).build();
    }
}
