package com.livehere.backend.domain.address.controller;

import com.livehere.backend.domain.address.service.AddressCandidate;
import com.livehere.backend.domain.address.service.AddressCandidateService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/address-candidates")
@RequiredArgsConstructor
@Tag(name = "Address", description = "핀 근처 주소 후보")
public class AddressCandidateController {

    private final AddressCandidateService addressCandidateService;

    @GetMapping
    @Operation(summary = "핀 근처 주소 후보", description = "핀으로 평가한 집을 저장할 때 고를 행안부 주소 후보를 돌려줍니다. "
            + "핀이 놓인 필지의 건물들이며, 없으면 빈 목록입니다. 좌표는 저장하지 않습니다.")
    public List<AddressCandidate> candidates(@RequestParam double lat, @RequestParam double lng) {
        return addressCandidateService.findNear(lat, lng);
    }
}
