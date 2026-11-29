package oneuldo.guardian.domain;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import oneuldo.member.domain.Member;

import java.time.Instant;
import java.util.UUID;

/** A guardian may read one player's reports while this link is ACTIVE. Revoked rows are kept as history. */
@Entity
@Table(name = "guardian_child_links")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class GuardianChildLink {
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "guardian_id", nullable = false, updatable = false)
    private Member guardian;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "child_id", nullable = false, updatable = false)
    private Member child;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private GuardianLinkStatus status;

    @Column(name = "approved_at", nullable = false, updatable = false)
    private Instant approvedAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    public GuardianChildLink(Member guardian, Member child, Instant approvedAt) {
        this.id = UUID.randomUUID();
        this.guardian = guardian;
        this.child = child;
        this.status = GuardianLinkStatus.ACTIVE;
        this.approvedAt = approvedAt;
    }

    public void revoke(Instant now) {
        if (status == GuardianLinkStatus.REVOKED) return;
        this.status = GuardianLinkStatus.REVOKED;
        this.revokedAt = now;
    }
}
