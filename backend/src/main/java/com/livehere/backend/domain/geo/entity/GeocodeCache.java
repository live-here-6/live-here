package com.livehere.backend.domain.geo.entity;

import com.livehere.backend.global.common.BaseCreatedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "geocode_caches")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class GeocodeCache extends BaseCreatedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 255)
    private String addressKey;

    @Column(nullable = false)
    private Double lat;

    @Column(nullable = false)
    private Double lng;

    @Builder
    private GeocodeCache(String addressKey, Double lat, Double lng) {
        this.addressKey = addressKey;
        this.lat = lat;
        this.lng = lng;
    }
}
