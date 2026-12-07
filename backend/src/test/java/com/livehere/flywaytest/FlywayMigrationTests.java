package com.livehere.flywaytest;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.global.HealthController;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestConstructor;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(classes = FlywayMigrationTests.TestApplication.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class FlywayMigrationTests {

    private static final String SCHEMA = "flyway_test_" + UUID.randomUUID().toString().replace("-", "");

    private final Flyway flyway;
    private final JdbcTemplate jdbcTemplate;
    private final EntityManager entityManager;
    private final TransactionTemplate transactionTemplate;
    private final HealthController healthController;

    FlywayMigrationTests(Flyway flyway, JdbcTemplate jdbcTemplate, EntityManager entityManager,
            org.springframework.transaction.PlatformTransactionManager transactionManager,
            HealthController healthController) {
        this.flyway = flyway;
        this.jdbcTemplate = jdbcTemplate;
        this.entityManager = entityManager;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.healthController = healthController;
    }

    @DynamicPropertySource
    static void configureIsolatedSchema(DynamicPropertyRegistry registry) {
        registry.add("spring.flyway.locations", () -> "classpath:db/migration-test");
        registry.add("spring.flyway.default-schema", () -> SCHEMA);
        registry.add("spring.flyway.schemas", () -> SCHEMA);
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> SCHEMA);
        registry.add("spring.docker.compose.enabled", () -> "false");
    }

    @Test
    void migrateOnceAndValidateJpaWithoutLosingData() {
        assertThat(flyway.info().applied())
                .filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .containsExactly("1");
        assertThat(flyway.getConfiguration().isBaselineOnMigrate()).isFalse();
        assertThat(flyway.getConfiguration().isCleanDisabled()).isTrue();
        assertThat(flyway.getConfiguration().isOutOfOrder()).isFalse();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT name FROM " + SCHEMA + ".migration_probes WHERE id = 1", String.class))
                .isEqualTo("preserved");
        transactionTemplate.executeWithoutResult(status -> {
            MigrationProbe probe = new MigrationProbe("jpa-valid");
            entityManager.persist(probe);
            entityManager.flush();
            entityManager.clear();
            assertThat(entityManager.find(MigrationProbe.class, probe.id).name).isEqualTo("jpa-valid");
            status.setRollbackOnly();
        });
        assertThat(healthController.health()).isEqualTo("ok");
    }

    @Configuration(proxyBeanMethods = false)
    @EnableAutoConfiguration
    @EntityScan(basePackageClasses = FlywayMigrationTests.class)
    @Import(HealthController.class)
    static class TestApplication {
    }

    @Entity
    @Table(name = "migration_probes")
    static class MigrationProbe {

        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;

        @jakarta.persistence.Column(nullable = false, length = 100)
        private String name;

        protected MigrationProbe() {
        }

        MigrationProbe(String name) {
            this.name = name;
        }
    }
}
