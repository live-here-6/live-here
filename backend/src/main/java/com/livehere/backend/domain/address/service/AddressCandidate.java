package com.livehere.backend.domain.address.service;

/** 저장할 때 고르는 행안부 주소. 저장 대상은 roadAddress(또는 jibunAddress), buildingName, bdMgtSn */
public record AddressCandidate(String roadAddress, String jibunAddress, String buildingName, String bdMgtSn) {
}
