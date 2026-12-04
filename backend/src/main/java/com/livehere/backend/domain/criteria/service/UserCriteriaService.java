package com.livehere.backend.domain.criteria.service;

import com.livehere.backend.domain.criteria.dto.CriteriaRequest;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserCriteriaService {

    private final UserCriteriaRepository criteriaRepository;
    private final UserRepository userRepository;
    private final EntityManager entityManager;

    public CriteriaResponse get(Long userId) {
        if (!userRepository.existsById(userId)) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        return criteriaRepository.findById(userId).map(CriteriaResponse::from)
                .orElseThrow(() -> new BusinessException(ErrorCode.CRITERIA_NOT_FOUND));
    }

    @Transactional
    public void save(Long userId, CriteriaRequest request) {
        // 기준이 없는 최초 PUT도 같은 사용자 행으로 직렬화해 중복 INSERT를 막는다.
        User user = entityManager.find(User.class, userId, LockModeType.PESSIMISTIC_WRITE);
        if (user == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        CriteriaRequest.Workplace workplace = request.workplace();
        CriteriaRequest.Weights weights = request.weights();
        UserCriteria criteria = criteriaRepository.findById(userId).orElse(null);
        if (criteria == null) {
            criteriaRepository.save(UserCriteria.builder().user(user)
                    .workplaceAddress(workplace.address()).workplaceBuildingName(workplace.buildingName())
                    .workplaceBuildingManagementNo(workplace.bdMgtSn())
                    .buildingType(request.buildingType()).preset(request.preset())
                    .weightPrice(weights.price()).weightCommute(weights.commute()).weightAmenity(weights.amenity())
                    .amenities(request.amenities()).build());
        } else {
            criteria.updateCriteria(workplace.address(), workplace.buildingName(), workplace.bdMgtSn(),
                    request.buildingType(), request.preset(), weights.price(), weights.commute(), weights.amenity(),
                    request.amenities());
        }
    }
}
