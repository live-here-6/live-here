package com.livehere.backend.domain.evaluation.repository;

import com.livehere.backend.domain.evaluation.entity.Evaluation;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EvaluationRepository extends JpaRepository<Evaluation, Long> {

    Optional<Evaluation> findByPublicIdAndUserId(UUID publicId, Long userId);

    Page<Evaluation> findAllByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);

    long countByUserId(Long userId);

    long deleteByPublicIdAndUserId(UUID publicId, Long userId);
}
