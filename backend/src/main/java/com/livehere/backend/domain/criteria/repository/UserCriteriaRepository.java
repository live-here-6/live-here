package com.livehere.backend.domain.criteria.repository;

import com.livehere.backend.domain.criteria.entity.UserCriteria;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserCriteriaRepository extends JpaRepository<UserCriteria, Long> {
}
