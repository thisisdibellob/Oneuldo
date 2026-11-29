package oneuldo.guardian.repository;

import oneuldo.guardian.domain.GuardianChildLink;
import oneuldo.guardian.domain.GuardianLinkStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GuardianChildLinkRepository extends JpaRepository<GuardianChildLink, UUID> {
    List<GuardianChildLink> findAllByGuardianIdAndStatusOrderByApprovedAtAsc(UUID guardianId, GuardianLinkStatus status);
    List<GuardianChildLink> findAllByChildIdAndStatusOrderByApprovedAtAsc(UUID childId, GuardianLinkStatus status);
    Optional<GuardianChildLink> findFirstByGuardianIdAndChildIdAndStatus(UUID guardianId, UUID childId, GuardianLinkStatus status);
    boolean existsByGuardianIdAndChildIdAndStatus(UUID guardianId, UUID childId, GuardianLinkStatus status);
}
