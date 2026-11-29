package oneuldo.guardian.domain;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import oneuldo.member.domain.Member;

import java.time.Instant;
import java.util.UUID;

/** One-time sharing code issued by a player. Only the SHA-256 hash of the code is stored. */
@Entity
@Table(name = "guardian_link_codes")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class GuardianLinkCode {
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "child_id", nullable = false, updatable = false)
    private Member child;

    @Column(name = "code_hash", nullable = false, unique = true, length = 64, updatable = false)
    private String codeHash;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "used_at")
    private Instant usedAt;

    @Column(name = "used_by")
    private UUID usedBy;

    public GuardianLinkCode(Member child, String codeHash, Instant createdAt, Instant expiresAt) {
        this.id = UUID.randomUUID();
        this.child = child;
        this.codeHash = codeHash;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public boolean isUsed() { return usedAt != null; }

    public boolean isExpired(Instant now) { return !now.isBefore(expiresAt); }

    public void use(UUID guardianId, Instant now) {
        this.usedAt = now;
        this.usedBy = guardianId;
    }

    /** A newer code replaces this one: it can no longer be redeemed. */
    public void expire(Instant now) {
        if (now.isBefore(expiresAt)) this.expiresAt = now;
    }
}
