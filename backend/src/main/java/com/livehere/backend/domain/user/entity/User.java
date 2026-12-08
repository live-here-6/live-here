package com.livehere.backend.domain.user.entity;

import com.livehere.backend.global.common.BaseCreatedEntity;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.common.enums.Provider;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "users")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class User extends BaseCreatedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30)
    private String nickname;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Provider provider;

    @Column(nullable = false, length = 100)
    private String providerUserId;

    @Convert(converter = SeoulDateTimeConverter.class)
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(nullable = false)
    private LocalDateTime lastLoginAt;

    // 이용약관, 개인정보 처리방침에 동의한 시각. null이면 아직 동의 전
    @Convert(converter = SeoulDateTimeConverter.class)
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    private LocalDateTime termsAgreedAt;

    @Builder
    private User(String nickname, Provider provider, String providerUserId) {
        this.nickname = nickname;
        this.provider = provider;
        this.providerUserId = providerUserId;
        // 가입이 곧 첫 로그인
        this.lastLoginAt = LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE);
    }

    public void recordLogin(LocalDateTime loginAt) {
        this.lastLoginAt = loginAt;
    }

    public void changeNickname(String nickname) {
        this.nickname = nickname;
    }

    // 다시 눌러도 처음 동의한 시각을 남긴다
    public void agreeTerms(LocalDateTime agreedAt) {
        if (termsAgreedAt == null) {
            this.termsAgreedAt = agreedAt;
        }
    }
}
