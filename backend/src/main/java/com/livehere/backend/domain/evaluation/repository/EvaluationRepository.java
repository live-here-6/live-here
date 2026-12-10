package com.livehere.backend.domain.evaluation.repository;

import com.livehere.backend.domain.evaluation.entity.Evaluation;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EvaluationRepository extends JpaRepository<Evaluation, Long> {

    Optional<Evaluation> findByPublicIdAndUserId(UUID publicId, Long userId);

    Page<Evaluation> findAllByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);

    long countByUserId(Long userId);

    long deleteByPublicIdAndUserId(UUID publicId, Long userId);

    long countByUserIdAndPublicIdIn(Long userId, Collection<UUID> publicIds);

    List<Evaluation> findAllByUserIdAndPublicIdIn(Long userId, Collection<UUID> publicIds);

    /** 시설(evaluation_amenities)은 DB의 ON DELETE CASCADE로 함께 지워진다. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Evaluation e where e.user.id = :userId and e.publicId in :publicIds")
    int deleteAllOwned(@Param("userId") Long userId, @Param("publicIds") Collection<UUID> publicIds);
}
