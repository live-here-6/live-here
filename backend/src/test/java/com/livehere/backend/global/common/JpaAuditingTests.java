package com.livehere.backend.global.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.livehere.backend.global.config.JpaAuditingConfig;
import com.livehere.fixture.auditing.AuditingFixtures.CreatedRecord;
import com.livehere.fixture.auditing.AuditingFixtures.UpdatedRecord;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.data.auditing.DateTimeProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(classes = JpaAuditingTests.AuditingTestConfig.class, properties = {
        "spring.docker.compose.enabled=false",
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.sql.init.mode=never",
        "spring.flyway.enabled=false",
        "spring.data.jpa.repositories.enabled=false"
})
@ContextConfiguration(initializers = AuditingDatabaseInitializer.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
@Transactional
class JpaAuditingTests {

    private static final LocalDateTime CREATED_AT = LocalDateTime.of(2026, 12, 2, 14, 30, 0, 123456000);
    private static final LocalDateTime UPDATED_AT = CREATED_AT.plusHours(1);

    private final EntityManager entityManager;
    private final JdbcTemplate jdbcTemplate;

    @MockitoBean(name = "auditingDateTimeProvider")
    private DateTimeProvider dateTimeProvider;

    JpaAuditingTests(EntityManager entityManager, JdbcTemplate jdbcTemplate) {
        this.entityManager = entityManager;
        this.jdbcTemplate = jdbcTemplate;
    }

    @BeforeEach
    void fixCreationTime() {
        when(dateTimeProvider.getNow()).thenReturn(Optional.of(CREATED_AT));
    }

    @Test
    void preserveCreationTimeWhenEntityChanges() {
        var record = new CreatedRecord("before");
        entityManager.persist(record);
        entityManager.flush();
        assertThat(record.getCreatedAt()).isEqualTo(CREATED_AT);

        when(dateTimeProvider.getNow()).thenReturn(Optional.of(UPDATED_AT));
        record.rename("after");
        ReflectionTestUtils.setField(record, "createdAt", UPDATED_AT);
        entityManager.flush();
        entityManager.clear();

        var stored = entityManager.find(CreatedRecord.class, record.getId());
        assertThat(stored.getCreatedAt()).isEqualTo(CREATED_AT);
        assertThat(stored.getName()).isEqualTo("after");
    }

    @Test
    void auditUpdatedAtWithoutAddingCreatedAt() {
        var record = new UpdatedRecord("before");
        entityManager.persist(record);
        entityManager.flush();
        assertThat(record.getUpdatedAt()).isEqualTo(CREATED_AT);

        when(dateTimeProvider.getNow()).thenReturn(Optional.of(UPDATED_AT));
        record.rename("after");
        entityManager.flush();
        entityManager.clear();

        assertThat(entityManager.find(UpdatedRecord.class, record.getId()).getUpdatedAt())
                .isEqualTo(UPDATED_AT);
        assertThat(jdbcTemplate.queryForList("""
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = 'updated_records'
                """, String.class)).containsExactlyInAnyOrder("id", "name", "updated_at");
    }

    @ParameterizedTest
    @ValueSource(strings = {"UTC", "Asia/Seoul", "America/New_York"})
    void preserveInstantAndSeoulTimeRegardlessOfDatabaseTimeZone(String timeZone) {
        jdbcTemplate.queryForObject("SELECT set_config('TimeZone', ?, true)", String.class, timeZone);
        var record = new CreatedRecord("time zone");
        entityManager.persist(record);
        entityManager.flush();
        entityManager.clear();

        var databaseTime = jdbcTemplate.queryForObject(
                "SELECT created_at FROM created_records WHERE id = ?",
                (resultSet, rowNumber) -> resultSet.getObject(1, OffsetDateTime.class), record.getId());
        assertThat(databaseTime.toInstant()).isEqualTo(
                CREATED_AT.atZone(SeoulDateTimeConverter.SEOUL_ZONE).toInstant());
        assertThat(entityManager.find(CreatedRecord.class, record.getId()).getCreatedAt())
                .isEqualTo(CREATED_AT);
        assertThat(jdbcTemplate.queryForObject("""
                SELECT data_type FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = 'created_records'
                    AND column_name = 'created_at'
                """, String.class)).isEqualTo("timestamp with time zone");
        assertThat(jdbcTemplate.queryForList("""
                SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()
                """, String.class)).containsExactlyInAnyOrder("created_records", "updated_records");
    }

    // @TestConfiguration이면 BackendApplication까지 불러와 도메인 빈(리포지토리 필요)이 섞인다
    @Configuration(proxyBeanMethods = false)
    @EnableAutoConfiguration
    @EntityScan(basePackageClasses = CreatedRecord.class)
    @Import(JpaAuditingConfig.class)
    static class AuditingTestConfig {
    }
}
