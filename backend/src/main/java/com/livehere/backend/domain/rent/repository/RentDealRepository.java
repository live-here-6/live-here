package com.livehere.backend.domain.rent.repository;

import com.livehere.backend.domain.rent.entity.RentDeal;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RentDealRepository extends JpaRepository<RentDeal, Long> {
}
