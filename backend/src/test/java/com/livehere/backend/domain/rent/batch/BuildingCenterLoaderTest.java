package com.livehere.backend.domain.rent.batch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.livehere.backend.global.config.JpaAuditingConfig;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

// 지어낸 내비DB 파일로만 테스트한다 (보안각서)
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class BuildingCenterLoaderTest {

    private final JdbcTemplate jdbcTemplate;
    private final BuildingCenterLoader loader;

    BuildingCenterLoaderTest(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
        this.loader = new BuildingCenterLoader(jdbcTemplate);
    }

    @Test
    void replaceAllWithBuildingsThatHaveCenter(@TempDir Path dir) throws Exception {
        NaviDb navi = FakeNaviDb.load(dir);
        loader.load(navi, "202609");

        // 다시 돌려도 같은 결과 (이전 기준월 행은 지워짐), 중심점 없는 건물 C는 빠짐
        assertThat(loader.load(navi, "202610")).isEqualTo(2);
        assertThat(jdbcTemplate.queryForList("SELECT trim(bd_mgt_sn) FROM building_centers ORDER BY 1", String.class))
                .containsExactly("A", "B");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM building_centers WHERE source_ym <> '202610'", Integer.class)).isZero();

        var expected = NaviDb.toWgs84(1_000_000, 2_000_000);
        assertThat(jdbcTemplate.queryForObject("SELECT lat FROM building_centers WHERE bd_mgt_sn = 'A'",
                Double.class)).isCloseTo(expected.lat(), within(1e-9));
    }

    @Test
    void refuseToWipeWithTooFewBuildings(@TempDir Path dir) throws Exception {
        NaviDb navi = FakeNaviDb.load(dir);
        for (int i = 0; i < 5; i++) {
            jdbcTemplate.update("""
                    INSERT INTO building_centers (bd_mgt_sn, lat, lng, source_ym, created_at)
                    VALUES (?, 0, 0, '202609', CURRENT_TIMESTAMP)
                    """, "X" + i);
        }

        // 새 2건 < 기존 5건의 절반 → 지우지 않고 멈춘다
        assertThatThrownBy(() -> loader.load(navi, "202610")).isInstanceOf(IllegalStateException.class);
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM building_centers", Integer.class)).isEqualTo(5);
    }
}
