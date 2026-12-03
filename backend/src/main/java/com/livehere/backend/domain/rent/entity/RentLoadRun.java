package com.livehere.backend.domain.rent.entity;

import com.livehere.backend.global.common.BaseCreatedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 적재 단위(종류, 구, 월)별 마지막 실행 결과. 다시 돌리면 이전 기록을 지우고 새로 남긴다. */
@Entity
@Table(name = "rent_load_runs")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RentLoadRun extends BaseCreatedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private RentSourceType sourceType;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(nullable = false, length = 5)
    private String sggCode;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(nullable = false, length = 6)
    private String dealYm;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private RentLoadStatus status;

    @Column(nullable = false)
    private Integer fetchedCount;

    @Column(nullable = false)
    private Integer matchedCount;

    @Column(length = 500)
    private String errorMessage;

    @Builder
    private RentLoadRun(RentSourceType sourceType, String sggCode, String dealYm, RentLoadStatus status,
            int fetchedCount, int matchedCount, String errorMessage) {
        this.sourceType = sourceType;
        this.sggCode = sggCode;
        this.dealYm = dealYm;
        this.status = status;
        this.fetchedCount = fetchedCount;
        this.matchedCount = matchedCount;
        this.errorMessage = errorMessage;
    }
}
