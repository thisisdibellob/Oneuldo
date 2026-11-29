package oneuldo.guardian.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import oneuldo.guardian.dto.GuardianDtos.LinkRequest;
import oneuldo.guardian.dto.GuardianDtos.LinkedChild;
import oneuldo.guardian.dto.GuardianReport;
import oneuldo.guardian.service.GuardianLinkService;
import oneuldo.guardian.service.GuardianReportService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

/**
 * Guardian side (보호자 앱). Every request needs a PARENT access token, and every child/report request checks an
 * ACTIVE link on the server. Contract: guardian-app/docs/API.md.
 */
@RestController
@RequestMapping("/api/guardians/me")
@RequiredArgsConstructor
public class GuardianController {
    private final GuardianLinkService links;
    private final GuardianReportService reports;

    @GetMapping("/children")
    public List<LinkedChild> children(@AuthenticationPrincipal Jwt jwt) {
        return links.children(guardian(jwt));
    }

    @PostMapping("/children/link")
    public ResponseEntity<Void> link(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody LinkRequest request) {
        links.redeem(guardian(jwt), request.code());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/children/{childId}")
    public ResponseEntity<Void> unlink(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID childId) {
        links.unlink(guardian(jwt), childId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/children/{childId}/reports")
    public List<GuardianReport> reports(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID childId) {
        return reports.reports(guardian(jwt), childId);
    }

    static UUID guardian(Jwt jwt) {
        if (!"PARENT".equals(jwt.getClaimAsString("role"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "GUARDIAN_ROLE_REQUIRED");
        return UUID.fromString(jwt.getSubject());
    }
}
