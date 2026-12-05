package com.livehere.backend.domain.user.repository;

import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.enums.Provider;
import java.time.LocalDateTime;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByProviderAndProviderUserId(Provider provider, String providerUserId);

    /** 마지막 로그인이 cutoff보다 앞선 사용자를 지우고 지운 수를 돌려준다. 관련 데이터는 DB FK CASCADE로 함께 지워진다. */
    @Modifying
    @Query("delete from User u where u.lastLoginAt < :cutoff")
    int deleteByLastLoginAtBefore(@Param("cutoff") LocalDateTime cutoff);
}
