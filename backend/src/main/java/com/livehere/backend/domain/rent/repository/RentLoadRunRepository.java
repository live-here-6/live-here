package com.livehere.backend.domain.rent.repository;

import com.livehere.backend.domain.rent.entity.RentLoadRun;
import com.livehere.backend.domain.rent.entity.RentSourceType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface RentLoadRunRepository extends JpaRepository<RentLoadRun, Long> {

    // 다시 돌린 단위는 이전 기록을 지우고 새로 남긴다 (UNIQUE 충돌 방지를 위해 바로 flush)
    @Modifying(flushAutomatically = true)
    @Query("DELETE FROM RentLoadRun r WHERE r.sourceType = :type AND r.sggCode = :sggCode AND r.dealYm = :dealYm")
    void deleteByUnit(RentSourceType type, String sggCode, String dealYm);
}
