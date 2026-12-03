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
        jdbcTemplate.update("DELETE FROM building_centers");
        jdbcTemplate.batchUpdate("""
                INSERT INTO building_centers (bd_mgt_sn, lat, lng, source_ym, created_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, rows);
        log.info("building center load {}: {} buildings", navidbYm, rows.size());
        return rows.size();
    }
}
