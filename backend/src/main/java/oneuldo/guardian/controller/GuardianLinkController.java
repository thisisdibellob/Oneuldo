package oneuldo.guardian.controller;

import lombok.RequiredArgsConstructor;
import oneuldo.guardian.dto.GuardianDtos.IssuedCode;
import oneuldo.guardian.dto.GuardianDtos.LinkedGuardian;
import oneuldo.guardian.service.GuardianLinkService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Player side (게임 앱 '가족' 화면). Issuing a code is the player's consent to share; the guardian then redeems it.
 * Any signed-in player may share (sign-up currently gives every account the PARENT role, so the role is not checked here).
 */
@RestController
@RequestMapping("/api/guardian-links")
@RequiredArgsConstructor
public class GuardianLinkController {
    private final GuardianLinkService links;

    @PostMapping("/codes")
    public IssuedCode issue(@AuthenticationPrincipal Jwt jwt) {
        return links.issueCode(UUID.fromString(jwt.getSubject()));
    }

    @GetMapping("/guardians")
    public List<LinkedGuardian> guardians(@AuthenticationPrincipal Jwt jwt) {
        return links.guardians(UUID.fromString(jwt.getSubject()));
    }

    @DeleteMapping("/guardians/{guardianId}")
    public ResponseEntity<Void> revoke(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID guardianId) {
        links.revokeGuardian(UUID.fromString(jwt.getSubject()), guardianId);
        return ResponseEntity.noContent().build();
    }
}
