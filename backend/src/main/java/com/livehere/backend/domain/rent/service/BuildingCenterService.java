package com.livehere.backend.domain.rent.service;

import com.livehere.backend.domain.rent.batch.NaviDb.LatLng;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** 건물관리번호 → 내비DB 건물중심점. 서버 안 시세 비교에만 쓰고 응답, 로그에 내보내지 않는다 (보안각서). */
@Service
public class BuildingCenterService {

    private final JdbcTemplate jdbcTemplate;

    public BuildingCenterService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** 숫자 25자리가 아니거나 내비DB에 없으면(기준월 이후 신축 등) empty → 호출측이 카카오 좌표를 쓴다 */
    public Optional<LatLng> findCenterByBuildingId(String bdMgtSn) {
        if (bdMgtSn == null || !bdMgtSn.matches("\\d{25}")) {
            return Optional.empty();
        }
        return jdbcTemplate.query("SELECT lat, lng FROM building_centers WHERE bd_mgt_sn = ?",
                (rs, i) -> new LatLng(rs.getDouble("lat"), rs.getDouble("lng")), bdMgtSn).stream().findFirst();
    }
}
