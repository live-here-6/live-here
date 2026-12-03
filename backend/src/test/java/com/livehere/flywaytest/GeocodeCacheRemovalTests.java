package com.livehere.flywaytest;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.BackendApplication;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

@SpringBootTest(classes = BackendApplication.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class GeocodeCacheRemovalTests {

    private final DataSource dataSource;

    GeocodeCacheRemovalTests(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void removeCacheFromFreshAndExistingDatabase(boolean upgradeFromV3) {
        String schema = "cache_removal_test_" + UUID.randomUUID().toString().replace("-", "");
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        Flyway latest = configureFlyway(schema, "4");
        try {
            if (upgradeFromV3) {
                configureFlyway(schema, "3").migrate();
                jdbc.update("INSERT INTO " + schema + ".users "
                        + "(id, nickname, provider, provider_user_id, created_at, last_login_at) "
                        + "VALUES (1, 'preserved', 'KAKAO', 'migration-test', now(), now())");
                jdbc.update("INSERT INTO " + schema + ".refresh_tokens "
                        + "(user_id, token_hash, expires_at, created_at) "
                        + "VALUES (1, ?, now() + interval '1 day', now())", "a".repeat(64));
                jdbc.update("INSERT INTO " + schema + ".geocode_caches "
                        + "(address_key, lat, lng, created_at) VALUES ('synthetic', 0, 0, now())");
            }

            assertThat(latest.migrate().migrationsExecuted).isEqualTo(upgradeFromV3 ? 1 : 4);
            assertThat(jdbc.queryForObject("SELECT to_regclass(?)::text", String.class,
                    schema + ".geocode_caches")).isNull();
            for (String table : new String[] {"users", "refresh_tokens"}) {
                assertThat(jdbc.queryForObject("SELECT count(*) FROM " + schema + "." + table,
                        Integer.class)).isEqualTo(upgradeFromV3 ? 1 : 0);
            }
            assertThat(latest.info().applied())
                    .filteredOn(migration -> migration.getVersion() != null)
                    .extracting(migration -> migration.getVersion().getVersion())
                    .containsExactly("1", "2", "3", "4");
            assertThat(latest.migrate().migrationsExecuted).isZero();
            latest.validate();
        } finally {
            // 이 테스트가 생성한 임의 이름의 schema만 정리한다.
            jdbc.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        }
    }

    private Flyway configureFlyway(String schema, String target) {
        return Flyway.configure().dataSource(dataSource)
                .locations("classpath:db/migration").schemas(schema).defaultSchema(schema)
                .target(target).cleanDisabled(true).baselineOnMigrate(false).outOfOrder(false).load();
    }
}
