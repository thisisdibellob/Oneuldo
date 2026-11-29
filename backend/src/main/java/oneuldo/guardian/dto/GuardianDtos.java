package oneuldo.guardian.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

/** Request and response bodies of the guardian link API (guardian-app/docs/API.md). */
public final class GuardianDtos {
    private GuardianDtos() {}

    /** POST /api/guardians/me/children/link */
    public record LinkRequest(@NotBlank @Size(max = 32) String code) {}

    /** GET /api/guardians/me/children item. */
    public record LinkedChild(UUID id, String name, Instant linkedAt) {}

    /** POST /api/guardian-links/codes (player side). The raw code is returned once and never stored. */
    public record IssuedCode(String code, Instant expiresAt) {}

    /** GET /api/guardian-links/guardians item (player side). */
    public record LinkedGuardian(UUID id, String name, Instant linkedAt) {}
}
