package com.livehere.backend.domain.workplace.service;

/** 나의 기준 회사 위치로 저장하는 행안부 주소 (PUT /api/me/criteria workplace와 같은 모양) */
public record WorkplaceCandidate(String address, String buildingName, String bdMgtSn) {
}
