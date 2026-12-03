package com.livehere.backend.domain.rent.repository;

import com.livehere.backend.domain.rent.entity.ParcelCoord;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ParcelCoordRepository extends JpaRepository<ParcelCoord, Long> {
}
