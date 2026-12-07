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

/** 지번 하나의 좌표 (행안부 내비게이션용DB). 좌표는 서버 안 반경 비교에만 쓰고 화면에 내보내지 않는다 (보안각서). */
@Entity
@Table(name = "parcel_coords")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ParcelCoord extends BaseCreatedEntity {

    public static final String SOURCE_JUSO_NAVI = "JUSO_NAVI";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(nullable = false, length = 10)
    private String bjdCode;

    @Column(nullable = false)
    private boolean mountain;

    @Column(nullable = false)
    private Integer mainNo;

    @Column(nullable = false)
    private Integer subNo;

    private Double lat;

    private Double lng;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private ParcelMatchStatus matchStatus;

    @Column(nullable = false, length = 20)
    private String source;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(nullable = false, length = 6)
    private String sourceYm;

    @Builder
    private ParcelCoord(String bjdCode, boolean mountain, Integer mainNo, Integer subNo,
            Double lat, Double lng, String sourceYm) {
        this.bjdCode = bjdCode;
        this.mountain = mountain;
        this.mainNo = mainNo;
        this.subNo = subNo;
        this.lat = lat;
        this.lng = lng;
        this.matchStatus = lat == null ? ParcelMatchStatus.NOT_FOUND : ParcelMatchStatus.MATCHED;
        this.source = SOURCE_JUSO_NAVI;
        this.sourceYm = sourceYm;
    }
}
