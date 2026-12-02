package com.livehere.backend.domain.geo.repository;

import com.livehere.backend.domain.geo.entity.GeocodeCache;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GeocodeCacheRepository extends JpaRepository<GeocodeCache, Long> {

    Optional<GeocodeCache> findByAddressKey(String addressKey);
}
