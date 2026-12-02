package com.livehere.backend.domain.user.repository;

import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.enums.Provider;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByProviderAndProviderUserId(Provider provider, String providerUserId);
}
