package oneuldo.guardian.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/** One code redeem attempt by a guardian; failures within a window limit further attempts. */
@Entity
@Table(name = "guardian_link_attempts")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class GuardianLinkAttempt {
    @Id
    private UUID id;

    @Column(name = "guardian_id", nullable = false, updatable = false)
    private UUID guardianId;

    @Column(name = "attempted_at", nullable = false, updatable = false)
    private Instant attemptedAt;

    @Column(nullable = false, updatable = false)
    private boolean success;

    public GuardianLinkAttempt(UUID guardianId, Instant attemptedAt, boolean success) {
        this.id = UUID.randomUUID();
        this.guardianId = guardianId;
        this.attemptedAt = attemptedAt;
        this.success = success;
    }
}
