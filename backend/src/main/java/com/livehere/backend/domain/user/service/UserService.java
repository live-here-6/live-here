package com.livehere.backend.domain.user.service;

import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.dto.MeResponse;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.common.enums.Provider;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository userRepository;
    private final UserCriteriaRepository userCriteriaRepository;

    public MeResponse getMe(Long userId) {
        // 토큰은 살아 있는데 탈퇴 등으로 사용자가 없으면 다시 로그인하게 401
        return userRepository.findById(userId)
                .map(user -> MeResponse.of(user, userCriteriaRepository.existsById(userId)))
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
    }

    // 이용약관, 개인정보 처리방침 동의. 이미 동의했으면 처음 시각을 그대로 둔다
    @Transactional
    public void agreeTerms(Long userId) {
        userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED))
                .agreeTerms(LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE));
    }

    @Transactional
    public void changeNickname(Long userId, String nickname) {
        userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED))
                .changeNickname(nickname);
    }

    /**
     * 회원 탈퇴. 나의 기준, 저장한 기록, refresh 토큰은 DB FK ON DELETE CASCADE로 함께 지워진다.
     * 이미 없는 사용자면 아무것도 하지 않는다 (다시 눌러도 204).
     * 카카오 사용자면 연결 끊기에 쓸 회원번호를 돌려준다 (호출은 커밋 뒤 WithdrawalService가 한다)
     */
    @Transactional
    public Optional<String> withdraw(Long userId) {
        Optional<User> user = userRepository.findById(userId);
        user.ifPresent(userRepository::delete);
        return user.filter(u -> u.getProvider() == Provider.KAKAO).map(User::getProviderUserId);
    }

    /**
     * 카카오 쪽에서 먼저 연결을 끊었을 때(연결 해제 웹훅) 우리 계정도 지운다. 없으면 아무것도 하지 않는다.
     * 카카오가 이미 끊었으므로 연결 끊기 API는 다시 부르지 않는다
     */
    @Transactional
    public void deleteByKakaoUserId(String kakaoUserId) {
        userRepository.findByProviderAndProviderUserId(Provider.KAKAO, kakaoUserId)
                .ifPresent(userRepository::delete);
    }

    /**
     * 1년 넘게 로그인하지 않은 계정 삭제 (개인정보 처리방침의 휴면 계정 정책). 탈퇴와 같이 CASCADE로 관련 데이터도 지운다.
     * 지우기 전에 카카오 회원번호를 모아 두고, 연결 끊기는 커밋 뒤 WithdrawalService가 한다
     */
    @Transactional
    public DeletedUsers deleteInactiveUsers(LocalDateTime now) {
        LocalDateTime cutoff = now.minusYears(1);
        List<String> kakaoUserIds = userRepository.findProviderUserIds(Provider.KAKAO, cutoff);
        int count = userRepository.deleteByLastLoginAtBefore(cutoff);
        return new DeletedUsers(count, kakaoUserIds);
    }

    public record DeletedUsers(int count, List<String> kakaoUserIds) {
    }
}
