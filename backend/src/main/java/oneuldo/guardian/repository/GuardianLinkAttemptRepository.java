package oneuldo.guardian.repository;

import oneuldo.guardian.domain.GuardianLinkAttempt;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.UUID;

public interface GuardianLinkAttemptRepository extends JpaRepository<GuardianLinkAttempt, UUID> {
    long countByGuardianIdAndSuccessFalseAndAttemptedAtAfter(UUID guardianId, Instant since);
}
