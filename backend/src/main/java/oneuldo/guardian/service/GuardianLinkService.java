package oneuldo.guardian.service;

import lombok.RequiredArgsConstructor;
import oneuldo.global.exception.MemberNotFoundException;
import oneuldo.guardian.domain.GuardianChildLink;
import oneuldo.guardian.domain.GuardianLinkAttempt;
import oneuldo.guardian.domain.GuardianLinkCode;
import oneuldo.guardian.domain.GuardianLinkStatus;
import oneuldo.guardian.dto.GuardianDtos.IssuedCode;
import oneuldo.guardian.dto.GuardianDtos.LinkedChild;
import oneuldo.guardian.dto.GuardianDtos.LinkedGuardian;
import oneuldo.guardian.repository.GuardianChildLinkRepository;
import oneuldo.guardian.repository.GuardianLinkAttemptRepository;
import oneuldo.guardian.repository.GuardianLinkCodeRepository;
import oneuldo.member.domain.Member;
import oneuldo.member.repository.MemberRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Sharing between a player (자녀) and a guardian (보호자).
 * <ul>
 *   <li>The player agrees to share and issues a one-time 8-character code (valid 10 minutes, replaces older codes).</li>
 *   <li>The guardian redeems it; only then does an ACTIVE link exist. Codes are stored as SHA-256 hashes.</li>
 *   <li>Five failed redeem attempts within 15 minutes block further attempts (429).</li>
 *   <li>Either side may revoke. Revoking never deletes play records.</li>
 * </ul>
 * Error bodies never reveal whether another family or player exists.
 */
@Service
@RequiredArgsConstructor
public class GuardianLinkService {
    static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
    static final int CODE_LENGTH = 8;
    static final Duration CODE_TTL = Duration.ofMinutes(10);
    static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);
    static final int MAX_FAILURES = 5;
    private static final Pattern CODE = Pattern.compile("^[" + ALPHABET + "]{" + CODE_LENGTH + "}$");

    private final MemberRepository members;
    private final GuardianChildLinkRepository links;
    private final GuardianLinkCodeRepository codes;
    private final GuardianLinkAttemptRepository attempts;
    private final SecureRandom random = new SecureRandom();
    private Clock clock = Clock.systemUTC();

    /** Tests only. */
    void useClock(Clock clock) { this.clock = clock; }

    @Transactional
    public IssuedCode issueCode(UUID childId) {
        Member child = members.findById(childId).orElseThrow(MemberNotFoundException::new);
        Instant now = clock.instant();
        for (GuardianLinkCode open : codes.findAllByChildIdAndUsedAtIsNullAndExpiresAtAfter(childId, now)) open.expire(now);
        String code;
        do { code = newCode(); } while (codes.findByCodeHash(hash(code)).isPresent());
        Instant expiresAt = now.plus(CODE_TTL);
        codes.save(new GuardianLinkCode(child, hash(code), now, expiresAt));
        return new IssuedCode(code, expiresAt);
    }

    /** Failed attempts are recorded even though the request fails, so they must not roll back. */
    @Transactional(noRollbackFor = ResponseStatusException.class)
    public void redeem(UUID guardianId, String rawCode) {
        Member guardian = members.findById(guardianId).orElseThrow(MemberNotFoundException::new);
        Instant now = clock.instant();
        if (attempts.countByGuardianIdAndSuccessFalseAndAttemptedAtAfter(guardianId, now.minus(FAILURE_WINDOW)) >= MAX_FAILURES)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "LINK_ATTEMPTS_EXCEEDED");
        String normalized = normalize(rawCode);
        if (!CODE.matcher(normalized).matches()) throw fail(guardianId, now, HttpStatus.BAD_REQUEST, "INVALID_LINK_CODE");
        GuardianLinkCode code = codes.findByCodeHash(hash(normalized)).orElse(null);
        if (code == null) throw fail(guardianId, now, HttpStatus.BAD_REQUEST, "INVALID_LINK_CODE");
        if (code.isUsed()) throw fail(guardianId, now, HttpStatus.CONFLICT, "LINK_CODE_USED");
        if (code.isExpired(now)) throw fail(guardianId, now, HttpStatus.GONE, "LINK_CODE_EXPIRED");
        Member child = code.getChild();
        if (child.getId().equals(guardianId)) throw fail(guardianId, now, HttpStatus.CONFLICT, "LINK_SELF");
        if (links.existsByGuardianIdAndChildIdAndStatus(guardianId, child.getId(), GuardianLinkStatus.ACTIVE))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "ALREADY_LINKED");
        links.save(new GuardianChildLink(guardian, child, now));
        code.use(guardianId, now);
        attempts.save(new GuardianLinkAttempt(guardianId, now, true));
    }

    @Transactional(readOnly = true)
    public List<LinkedChild> children(UUID guardianId) {
        return links.findAllByGuardianIdAndStatusOrderByApprovedAtAsc(guardianId, GuardianLinkStatus.ACTIVE).stream()
                .map(link -> new LinkedChild(link.getChild().getId(), displayName(link.getChild()), link.getApprovedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<LinkedGuardian> guardians(UUID childId) {
        return links.findAllByChildIdAndStatusOrderByApprovedAtAsc(childId, GuardianLinkStatus.ACTIVE).stream()
                .map(link -> new LinkedGuardian(link.getGuardian().getId(), displayName(link.getGuardian()), link.getApprovedAt()))
                .toList();
    }

    /** Guardian removes a child. */
    @Transactional
    public void unlink(UUID guardianId, UUID childId) {
        activeLink(guardianId, childId).revoke(clock.instant());
    }

    /** Player stops sharing with a guardian. */
    @Transactional
    public void revokeGuardian(UUID childId, UUID guardianId) {
        activeLink(guardianId, childId).revoke(clock.instant());
    }

    /** Every child/report request checks this on the server; a client-side childId check is not authorization. */
    @Transactional(readOnly = true)
    public void requireActiveLink(UUID guardianId, UUID childId) {
        if (!links.existsByGuardianIdAndChildIdAndStatus(guardianId, childId, GuardianLinkStatus.ACTIVE))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NO_ACTIVE_LINK");
    }

    private GuardianChildLink activeLink(UUID guardianId, UUID childId) {
        return links.findFirstByGuardianIdAndChildIdAndStatus(guardianId, childId, GuardianLinkStatus.ACTIVE)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "NO_ACTIVE_LINK"));
    }

    private ResponseStatusException fail(UUID guardianId, Instant now, HttpStatus status, String reason) {
        attempts.save(new GuardianLinkAttempt(guardianId, now, false));
        return new ResponseStatusException(status, reason);
    }

    private String newCode() {
        var builder = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) builder.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return builder.toString();
    }

    static String normalize(String raw) {
        return raw == null ? "" : raw.replaceAll("[\\s-]", "").toUpperCase(java.util.Locale.ROOT);
    }

    static String hash(String code) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(code.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String displayName(Member member) {
        return member.getName() == null || member.getName().isBlank() ? "이름 없음" : member.getName();
    }
}
