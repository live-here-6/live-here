package com.livehere.fixture.auditing;

import com.livehere.backend.global.common.BaseCreatedEntity;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

public final class AuditingFixtures {

    private AuditingFixtures() {
    }

    @Entity
    @Table(name = "created_records")
    @Getter
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class CreatedRecord extends BaseCreatedEntity {

        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;

        @Column(nullable = false)
        private String name;

        public CreatedRecord(String name) {
            this.name = name;
        }

        public void rename(String name) {
            this.name = name;
        }
    }

    @Entity
    @Table(name = "updated_records")
    @Getter
    @EntityListeners(AuditingEntityListener.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class UpdatedRecord {

        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;

        @Column(nullable = false)
        private String name;

        @LastModifiedDate
        @Convert(converter = SeoulDateTimeConverter.class)
        @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
        @Column(name = "updated_at", nullable = false)
        private LocalDateTime updatedAt;

        public UpdatedRecord(String name) {
            this.name = name;
        }

        public void rename(String name) {
            this.name = name;
        }
    }
}
