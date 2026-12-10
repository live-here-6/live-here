package com.livehere.backend.domain.evaluation.service;

import com.livehere.backend.domain.criteria.service.UserCriteriaService;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse;
import com.livehere.backend.domain.evaluation.dto.SavedEvaluationRequest;
import com.livehere.backend.domain.evaluation.dto.SavedEvaluationResponse;
import com.livehere.backend.domain.evaluation.entity.Evaluation;
import com.livehere.backend.domain.evaluation.repository.EvaluationRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import com.livehere.backend.global.exception.ErrorResponseDto.FieldErrorDto;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

@Service
@Validated
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SavedEvaluationService {
    private static final int LIMIT = 100;
    private final EvaluationRepository repository;
    private final UserCriteriaService criteriaService;
    private final EntityManager entityManager;

    @Transactional
    public SavedEvaluationResponse save(Long userId, @NotNull @Valid SavedEvaluationRequest request) {
        // 기준 PUT과 동일한 사용자 행을 잠가 기준 사본·중복·상한을 한 트랜잭션에서 결정한다.
        User user = lockUser(userId);
        var criteria = criteriaService.get(userId);
        var weights = request.appliedWeights();
        if (criteria.amenities().isEmpty() && weights.amenity() > 0) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, List.of(
                    new FieldErrorDto("appliedWeights.amenity", "시설 미선택 시 생활 비중은 0이어야 합니다.")));
        }
        var snapshot = new SavedEvaluationResponse.SavedCriteria(criteria.workplace(), request.appliedPreset(),
                new CriteriaResponse.Weights(weights.price(), weights.commute(), weights.amenity()), criteria.amenities());
        var saved = repository.findAllByUserIdOrderByCreatedAtDescIdDesc(userId, PageRequest.of(0, LIMIT));
        boolean duplicate = saved.stream().map(SavedEvaluationResponse::from)
                .anyMatch(value -> value.house().equals(SavedEvaluationResponse.House.from(request)) && value.criteria().equals(snapshot));
        if (duplicate) {
            throw new BusinessException(ErrorCode.EVALUATION_ALREADY_EXISTS);
        }
        if (saved.getTotalElements() >= LIMIT) {
            throw new BusinessException(ErrorCode.EVALUATION_LIMIT_EXCEEDED);
        }
        var workplace = criteria.workplace();
        var entity = Evaluation.builder().user(user).address(request.address())
                .buildingName(request.buildingName()).buildingManagementNo(request.bdMgtSn())
                .buildingType(request.buildingType()).deposit(request.deposit()).monthlyRent(request.monthlyRent())
                .exclusiveArea(request.exclusiveArea())
                .workplaceAddress(workplace.address()).workplaceBuildingName(workplace.buildingName())
                .workplaceBuildingManagementNo(workplace.bdMgtSn()).preset(request.appliedPreset())
                .weightPrice(weights.price()).weightCommute(weights.commute()).weightAmenity(weights.amenity())
                .amenities(criteria.amenities()).build();
        return SavedEvaluationResponse.from(repository.saveAndFlush(entity));
    }

    public SavedEvaluationResponse.Page list(Long userId, int page, int size) {
        if (page < 0 || size < 1 || size > LIMIT) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        var result = repository.findAllByUserIdOrderByCreatedAtDescIdDesc(userId, PageRequest.of(page, size));
        return new SavedEvaluationResponse.Page(result.stream().map(SavedEvaluationResponse::from)
                .map(SavedEvaluationResponse::summary).toList(), page, size,
                result.getTotalElements(), result.getTotalPages());
    }

    public SavedEvaluationResponse get(Long userId, UUID id) {
        return SavedEvaluationResponse.from(findOwned(userId, id));
    }

    @Transactional
    public SavedEvaluationResponse updateNickname(Long userId, UUID id, String nickname) {
        lockUser(userId);
        var saved = findOwned(userId, id);
        saved.updateNickname(nickname);
        return SavedEvaluationResponse.from(saved);
    }

    /** 같은 집 묶음의 별명. 전부 내 기록인지 먼저 확인하고, 하나라도 아니면 아무것도 바꾸지 않는다 */
    @Transactional
    public void updateNicknames(Long userId, List<UUID> ids, String nickname) {
        requireIds(ids);
        lockUser(userId);
        if (repository.countByUserIdAndPublicIdIn(userId, ids) != ids.size()) {
            throw new BusinessException(ErrorCode.EVALUATION_NOT_FOUND);
        }
        repository.findAllByUserIdAndPublicIdIn(userId, ids).forEach(saved -> saved.updateNickname(nickname));
    }

    @Transactional
    public void delete(Long userId, List<UUID> ids) {
        requireIds(ids);
        lockUser(userId);
        // 전부 소유자 검증 후 삭제한다. 타인/없는 ID가 섞이면 아무것도 지우지 않는다.
        // 집마다 조회, 삭제하지 않고 개수 확인 1번 + 삭제 1번으로 끝낸다 (시설은 DB CASCADE)
        if (repository.countByUserIdAndPublicIdIn(userId, ids) != ids.size()) {
            throw new BusinessException(ErrorCode.EVALUATION_NOT_FOUND);
        }
        repository.deleteAllOwned(userId, ids);
    }

    private void requireIds(List<UUID> ids) {
        if (ids == null || ids.isEmpty() || ids.size() > LIMIT || ids.stream().anyMatch(java.util.Objects::isNull)
                || ids.stream().distinct().count() != ids.size()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
    }

    private Evaluation findOwned(Long userId, UUID id) {
        return repository.findByPublicIdAndUserId(id, userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.EVALUATION_NOT_FOUND));
    }

    private User lockUser(Long userId) {
        User user = entityManager.find(User.class, userId, LockModeType.PESSIMISTIC_WRITE);
        if (user == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        return user;
    }
}
