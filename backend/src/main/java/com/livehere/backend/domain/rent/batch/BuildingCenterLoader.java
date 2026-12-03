package com.livehere.backend.domain.rent.batch;

import java.util.ArrayList;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 내비DB 건물중심점을 building_centers에 통째로 다시 넣는다. 로그에는 건수만 남긴다 (보안각서). */
@Slf4j
@Service
public class BuildingCenterLoader {

    private final JdbcTemplate jdbcTemplate;

    public BuildingCenterLoader(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public int load(NaviDb navi, String navidbYm) {
        List<Object[]> rows = new ArrayList<>();
        navi.forEachBuildingCenter((id, c) -> rows.add(new Object[] {id, c.lat(), c.lng(), navidbYm}));
        // 잘린 파일이나 잘못된 폴더로 기존 좌표를 지우지 않게: 비었거나 지금의 절반도 안 되면 멈춘다
        Integer existing = jdbcTemplate.queryForObject("SELECT count(*) FROM building_centers", Integer.class);
        if (rows.isEmpty() || rows.size() * 2 < existing) {
            throw new IllegalStateException(
                    "내비DB 건물 수가 너무 적어요: 새 " + rows.size() + "건, 기존 " + existing + "건");
        }
        jdbcTemplate.update("DELETE FROM building_centers");
        jdbcTemplate.batchUpdate("""
                INSERT INTO building_centers (bd_mgt_sn, lat, lng, source_ym, created_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, rows);
        log.info("building center load {}: {} buildings", navidbYm, rows.size());
        return rows.size();
    }
}
