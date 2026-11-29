package oneuldo.guardian.repository;

import oneuldo.guardian.domain.GuardianLinkCode;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GuardianLinkCodeRepository extends JpaRepository<GuardianLinkCode, UUID> {
    Optional<GuardianLinkCode> findByCodeHash(String codeHash);
    List<GuardianLinkCode> findAllByChildIdAndUsedAtIsNullAndExpiresAtAfter(UUID childId, Instant now);
}
