package oneuldo.guardian.service;

import lombok.RequiredArgsConstructor;
import oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysis;
import oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysisRun;
import oneuldo.behaviorlog.analysis.repository.AiBehaviorAnalysisRepository;
import oneuldo.behaviorlog.domain.BehaviorLog;
import oneuldo.behaviorlog.domain.payload.ShoppingBehaviorPayload;
import oneuldo.behaviorlog.domain.type.SessionEndReason;
import oneuldo.behaviorlog.profile.domain.AiUserProfile;
import oneuldo.behaviorlog.profile.repository.AiUserProfileRepository;
import oneuldo.behaviorlog.repository.BehaviorLogRepository;
import oneuldo.guardian.dto.GuardianReport;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Builds the guardian's report list for one linked player from what the server already stores:
 * behavior_logs (SHOP.* events), ai_analysis_jobs, ai_behavior_analyses and ai_user_profiles.
 * It never calls the AI. Agent, persona and replay plays are excluded. Only finished market plays are listed.
 */
@Service
@RequiredArgsConstructor
public class GuardianReportService {
    static final Map<String, String> SHELF_LABELS = Map.of(
            "fresh", "냉장 식품", "produce", "과일/채소", "meal", "간편 식품", "drink", "음료", "household", "생활용품");
    static final Map<String, String> EVENT_LABELS = Map.ofEntries(
            Map.entry("SHOP.SESSION_STARTED", "장보기 시작"), Map.entry("SHOP.SESSION_ENDED", "장보기 끝"),
            Map.entry("SHOP.SHELF_OPENED", "매대 열기"), Map.entry("SHOP.SHELF_CLOSED", "매대 닫기"),
            Map.entry("SHOP.QUANTITY_CHANGED", "수량 바꾸기"), Map.entry("SHOP.ITEM_REMOVED", "상품 내려놓기"),
            Map.entry("SHOP.STAFF_HELP_REQUESTED", "직원에게 도움 요청"), Map.entry("SHOP.CART_OPENED", "장바구니 확인"),
            Map.entry("SHOP.CHECKOUT_ENTERED", "계산대 도착"), Map.entry("SHOP.CHECKOUT_SUBMITTED", "계산 제출"),
            Map.entry("SHOP.MOVEMENT_STOPPED", "멈춤"), Map.entry("SHOP.TARGET_PASSED", "목표 매대 지나침"),
            Map.entry("SHOP.TIME_LIMIT_EXPIRED", "제한 시간 끝"), Map.entry("SHOP.BRIEFING_ADVANCED", "안내 보기"));
    private static final Set<SessionEndReason> COMPLETED = EnumSet.of(
            SessionEndReason.COMPLETED, SessionEndReason.FLOW_FINISHED, SessionEndReason.EXIT_AFTER_SUBMISSION);

    private final GuardianLinkService linkService;
    private final BehaviorLogRepository logs;
    private final AiBehaviorAnalysisRepository analyses;
    private final AiUserProfileRepository profiles;
    private final JdbcTemplate db;
    private final ObjectMapper mapper;

    @Transactional(readOnly = true)
    public List<GuardianReport> reports(UUID guardianId, UUID childId) {
        linkService.requireActiveLink(guardianId, childId);
        Map<UUID, List<BehaviorLog>> sessions = new LinkedHashMap<>();
        for (BehaviorLog log : logs.findAllByMemberIdOrderByOccurredAtAsc(childId)) {
            if (log.getEventCode() == null || !log.getEventCode().startsWith("SHOP.")) continue;
            sessions.computeIfAbsent(log.getSessionId(), id -> new ArrayList<>()).add(log);
        }
        List<GuardianReport> reports = new ArrayList<>();
        for (var entry : sessions.entrySet()) {
            var events = entry.getValue();
            events.sort(Comparator.comparingLong(BehaviorLog::getEventSequence));
            if (events.stream().anyMatch(GuardianReportService::isSynthetic)) continue;
            build(childId, entry.getKey(), events).ifPresent(reports::add);
        }
        reports.sort(Comparator.comparing(GuardianReport::completedAt).reversed());
        return reports;
    }

    Optional<GuardianReport> build(UUID childId, UUID sessionId, List<BehaviorLog> events) {
        BehaviorLog ended = last(events, "SHOP.SESSION_ENDED");
        if (ended == null) return Optional.empty(); // still playing or the end never reached the server
        BehaviorLog started = Optional.ofNullable(first(events, "SHOP.SESSION_STARTED")).orElse(events.getFirst());
        Instant startAt = started.getOccurredAt();
        long duration = Math.max(0, Duration.between(startAt, ended.getOccurredAt()).toSeconds());
        JsonNode startContent = content(started), endContent = content(ended);
        JsonNode mission = startContent.path("sceneSnapshot").path("mission");

        String title = text(mission.path("title"), text(startContent.path("title"), "장보기"));
        long budget = mission.path("budget").isNumber() ? mission.path("budget").asLong()
                : started.getPayload() instanceof ShoppingBehaviorPayload p && p.budgetAmount() != null ? p.budgetAmount() : 0;
        long timeLimit = mission.path("timeLimitSeconds").isNumber() ? mission.path("timeLimitSeconds").asLong()
                : startContent.path("timeLimitSeconds").asLong(0);
        var objectives = objectives(startContent, endContent);
        String conditions = "물품 " + objectives.size() + "종 · 예산 " + String.format("%,d", budget) + "원"
                + (timeLimit > 0 ? " · 제한 시간 " + Math.max(1, Math.round(timeLimit / 60.0)) + "분" : "");
        var reason = ended.getSessionEndContext() == null ? null : ended.getSessionEndContext().reason();
        String status = reason != null && COMPLETED.contains(reason) ? "completed" : "stopped";
        int supportCount = (int) events.stream().filter(e -> "SHOP.STAFF_HELP_REQUESTED".equals(e.getEventCode())).count();

        var analysis = analysisFor(childId, sessionId);
        String analysisStatus = analysis.status();
        AiBehaviorAnalysis result = analysis.ready() ? analysis.run().getResult() : null;
        AiBehaviorAnalysis profile = analysis.profile();

        String verdict = "undetermined", summary = "", nextPractice = "";
        List<GuardianReport.Finding> findings = List.of();
        List<String> uncertainties = List.of();
        if (result != null) {
            var assessment = Optional.ofNullable(result.sessionAssessments()).orElse(List.of()).stream()
                    .filter(a -> sessionId.equals(a.sessionId())).findFirst();
            verdict = assessment.map(a -> switch (String.valueOf(a.judgment())) {
                case "SUCCESS" -> "achieved";
                case "FAILURE" -> "partial";
                default -> "undetermined";
            }).orElse("undetermined");
            summary = assessment.map(AiBehaviorAnalysis.SessionAssessment::explanation).filter(s -> !s.isBlank())
                    .orElse(Objects.requireNonNullElse(result.summary(), ""));
            Map<UUID, BehaviorLog> byId = events.stream().collect(Collectors.toMap(BehaviorLog::getId, e -> e, (a, b) -> a));
            AiBehaviorAnalysis source = profile != null ? profile : result;
            findings = Optional.ofNullable(source.findings()).orElse(List.of()).stream()
                    .filter(f -> f.evidenceEventIds() != null && f.evidenceEventIds().stream().anyMatch(byId::containsKey))
                    .map(f -> finding(f, byId, startAt)).toList();
            var plan = source.practicePlan() != null ? source.practicePlan() : result.practicePlan();
            nextPractice = plan == null || plan.goal() == null ? "" : plan.goal();
            uncertainties = Optional.ofNullable(result.uncertainties()).orElse(List.of());
        }
        return Optional.of(new GuardianReport(sessionId.toString(), childId.toString(), "market", title,
                ended.getOccurredAt(), duration, status, analysisStatus, verdict, summary, conditions, supportCount,
                objectives, findings, nextPractice, uncertainties, route(startContent, events, startAt, duration),
                analysis.ready() ? analysis.run().getCreatedAt() : null, "human"));
    }

    record AnalysisLookup(String status, AiBehaviorAnalysisRun run, AiBehaviorAnalysis profile) {
        boolean ready() { return run != null && "READY".equals(run.getStatus()) && run.getResult() != null; }
    }

    /** Job table first (queued/running/failed state), then the profile's source analysis for older plays. */
    AnalysisLookup analysisFor(UUID childId, UUID sessionId) {
        String jobStatus = null;
        UUID analysisId = null;
        try {
            var rows = db.queryForList("SELECT status, analysis_id FROM ai_analysis_jobs WHERE member_id=? AND session_id=? ORDER BY created_at DESC LIMIT 1",
                    childId, sessionId);
            if (!rows.isEmpty()) {
                jobStatus = String.valueOf(rows.getFirst().get("status"));
                Object id = rows.getFirst().get("analysis_id");
                if (id != null) analysisId = id instanceof UUID u ? u : UUID.fromString(id.toString());
            }
        } catch (DataAccessException missingJobTable) {
            // The job table is optional (QUEST/ANALYSIS durable jobs may be disabled); fall back to the profile link.
        }
        Optional<AiUserProfile> profile = profiles.findFirstByMemberIdAndSourceSessionIdOrderByCreatedAtDesc(childId, sessionId);
        if (analysisId == null) analysisId = profile.map(AiUserProfile::getSourceAnalysisId).orElse(null);
        AiBehaviorAnalysisRun run = analysisId == null ? null : analyses.findByIdAndMemberId(analysisId, childId).orElse(null);
        AiBehaviorAnalysis readyProfile = profile.filter(p -> "READY".equals(p.getStatus())).map(AiUserProfile::getProfile).orElse(null);
        String status;
        if (run != null && "READY".equals(run.getStatus()) && run.getResult() != null) status = "ready";
        else if ("QUEUED".equals(jobStatus) || "RUNNING".equals(jobStatus)) status = "pending";
        else if ("FAILED".equals(jobStatus) || run != null) status = "failed";
        else status = "pending";
        return new AnalysisLookup(status, run, readyProfile);
    }

    private List<GuardianReport.Objective> objectives(JsonNode start, JsonNode end) {
        Map<String, Integer> selected = new HashMap<>();
        for (JsonNode p : end.path("objectiveProgress")) selected.put(p.path("productId").asString(""), p.path("selectedQuantity").asInt(0));
        JsonNode cart = end.path("cart");
        var list = new ArrayList<GuardianReport.Objective>();
        JsonNode constraints = start.path("objectiveConstraints");
        if (constraints.isArray() && !constraints.isEmpty()) {
            for (JsonNode c : constraints) {
                String productId = c.path("productId").asString("");
                int quantity = c.path("quantity").asInt(0);
                int have = selected.containsKey(productId) ? selected.get(productId) : inCart(cart, c.path("acceptedProductIds"), productId);
                list.add(objective(text(c.path("label"), productId), quantity, quantity > 0 && have >= quantity));
            }
            return list;
        }
        for (JsonNode o : start.path("sceneSnapshot").path("mission").path("objectives")) {
            String productId = o.path("productId").asString("");
            int quantity = o.path("quantity").asInt(0);
            int have = selected.containsKey(productId) ? selected.get(productId) : cart.path(productId).asInt(0);
            list.add(new GuardianReport.Objective(productId, quantity, "개", quantity > 0 && have >= quantity));
        }
        return list;
    }

    /** The game's label carries the quantity ("바나나 1송이"); the guardian app shows quantity and unit itself. */
    static GuardianReport.Objective objective(String label, int quantity, boolean achieved) {
        var m = java.util.regex.Pattern.compile("^(.*\\S)\\s+(\\d+)\\s*(\\S+)$").matcher(label);
        if (m.matches() && Integer.parseInt(m.group(2)) == quantity) return new GuardianReport.Objective(m.group(1), quantity, m.group(3), achieved);
        return new GuardianReport.Objective(label, quantity, "개", achieved);
    }

    private static int inCart(JsonNode cart, JsonNode accepted, String productId) {
        if (!accepted.isArray() || accepted.isEmpty()) return cart.path(productId).asInt(0);
        int total = 0;
        for (JsonNode id : accepted) total += cart.path(id.asString("")).asInt(0);
        return total;
    }

    private static GuardianReport.Finding finding(AiBehaviorAnalysis.Finding f, Map<UUID, BehaviorLog> byId, Instant startAt) {
        List<UUID> inSession = f.evidenceEventIds().stream().filter(byId::containsKey).toList();
        String evidence = inSession.stream().map(byId::get)
                .map(e -> EVENT_LABELS.getOrDefault(e.getEventCode(), e.getEventCode()) + " (" + clock(Duration.between(startAt, e.getOccurredAt())) + ")")
                .collect(Collectors.joining(", "));
        return new GuardianReport.Finding(f.id(), nz(f.observation()), nz(f.interpretation()), evidence,
                inSession.stream().map(UUID::toString).toList(), nz(f.suggestedSupport()),
                Optional.ofNullable(f.alternativeExplanations()).orElse(List.of()));
    }

    /** Layout from the play's own scene snapshot; points are the recorded movement samples, never an intended path. */
    GuardianReport.Route route(JsonNode start, List<BehaviorLog> events, Instant startAt, long duration) {
        JsonNode geometryText = start.path("sceneSnapshot").path("startingConditions").path("geometry");
        if (!geometryText.isString()) return null;
        JsonNode env;
        try { env = mapper.readTree(geometryText.asString()); } catch (RuntimeException notJson) { return null; }
        double width = env.path("world").path("width").asDouble(0), height = env.path("world").path("height").asDouble(0);
        if (width <= 0 || height <= 0) return null;
        var fixtures = new ArrayList<GuardianReport.Fixture>();
        for (var shelf : env.path("shelves").properties()) {
            JsonNode r = shelf.getValue();
            fixtures.add(new GuardianReport.Fixture(shelf.getKey(), r.path("x").asDouble(), r.path("y").asDouble(),
                    r.path("width").asDouble(), r.path("height").asDouble(), SHELF_LABELS.getOrDefault(shelf.getKey(), shelf.getKey()), "shelf"));
        }
        int n = 0;
        for (JsonNode c : env.path("checkouts")) {
            JsonNode r = c.path("rect");
            fixtures.add(new GuardianReport.Fixture(c.path("id").asString("checkout-" + n), r.path("x").asDouble(), r.path("y").asDouble(),
                    r.path("width").asDouble(), r.path("height").asDouble(), (++n) + "번 계산대", "checkout"));
        }
        JsonNode gate = env.path("entrance").path("gate");
        if (gate.isObject()) fixtures.add(new GuardianReport.Fixture("entrance", gate.path("x").asDouble(), gate.path("y").asDouble(),
                gate.path("width").asDouble(), gate.path("height").asDouble(), "입구", "entrance"));
        JsonNode exit = env.path("exit");
        if (exit.isObject()) fixtures.add(new GuardianReport.Fixture("exit", exit.path("x").asDouble() - 12, exit.path("y").asDouble() - 12, 24, 24, "출구", "exit"));

        var points = new ArrayList<GuardianReport.Point>();
        var actions = new ArrayList<GuardianReport.Action>();
        int segment = 0;
        GuardianReport.Point lastKnown = null;
        for (BehaviorLog e : events) {
            String code = e.getEventCode();
            if ("SHOP.REPLAY_CONTEXT_CHANGED".equals(code) && !points.isEmpty()) { segment++; lastKnown = null; continue; }
            double t = Math.min(duration, Math.max(0, Duration.between(startAt, e.getOccurredAt()).toMillis() / 1000.0));
            var p = e.getPayload() instanceof ShoppingBehaviorPayload s ? s : null;
            boolean hasXY = p != null && p.x() != null && p.y() != null;
            if ("SHOP.MOVEMENT_SAMPLED".equals(code) && hasXY) {
                lastKnown = new GuardianReport.Point(p.x(), p.y(), t, segment);
                points.add(lastKnown);
                continue;
            }
            String kind = actionKind(code, p);
            if (kind == null) continue;
            double x, y; String source;
            if (hasXY) { x = p.x(); y = p.y(); source = "recorded"; }
            else if (lastKnown != null) { x = lastKnown.x(); y = lastKnown.y(); source = "last-known"; }
            else continue;
            String shelf = p != null && p.stationId() != null ? SHELF_LABELS.getOrDefault(p.stationId(), "") : "";
            String label = switch (kind) {
                case "shelf-opened" -> (shelf.isEmpty() ? "" : shelf + " ") + "매대 열기";
                case "shelf-closed" -> (shelf.isEmpty() ? "" : shelf + " ") + "매대 닫기";
                case "item-added" -> "상품 담기";
                case "item-removed" -> "상품 내려놓기";
                default -> "직원과 대화";
            };
            actions.add(new GuardianReport.Action(e.getId().toString(), x, y, t, segment, kind, label, source));
        }
        return new GuardianReport.Route(width, height, duration, fixtures, points, actions);
    }

    private static String actionKind(String code, ShoppingBehaviorPayload p) {
        return switch (code) {
            case "SHOP.SHELF_OPENED" -> "shelf-opened";
            case "SHOP.SHELF_CLOSED" -> "shelf-closed";
            case "SHOP.ITEM_REMOVED" -> "item-removed";
            case "SHOP.STAFF_HELP_REQUESTED" -> "staff-talked";
            case "SHOP.QUANTITY_CHANGED" -> p == null || p.quantityBefore() == null || p.quantityAfter() == null
                    || p.quantityAfter().equals(p.quantityBefore()) ? null
                    : p.quantityAfter() > p.quantityBefore() ? "item-added" : "item-removed";
            default -> null;
        };
    }

    /** Agent actors, persona replays and app replays of traces are not a real player's record. */
    static boolean isSynthetic(BehaviorLog log) {
        if (!(log.getPayload() instanceof ShoppingBehaviorPayload p) || p.marketContent() == null) return false;
        var c = p.marketContent();
        return "AGENT".equals(c.get("controlSource")) || c.containsKey("agentContext") || c.containsKey("replayExecutionContext");
    }

    private JsonNode content(BehaviorLog log) {
        if (log.getPayload() instanceof ShoppingBehaviorPayload p && p.marketContent() != null) return mapper.valueToTree(p.marketContent());
        return mapper.createObjectNode();
    }

    private static BehaviorLog first(List<BehaviorLog> events, String code) {
        return events.stream().filter(e -> code.equals(e.getEventCode())).findFirst().orElse(null);
    }

    private static BehaviorLog last(List<BehaviorLog> events, String code) {
        BehaviorLog found = null;
        for (BehaviorLog e : events) if (code.equals(e.getEventCode())) found = e;
        return found;
    }

    private static String text(JsonNode node, String fallback) {
        return node != null && node.isString() && !node.asString().isBlank() ? node.asString() : fallback;
    }

    private static String nz(String s) { return s == null ? "" : s; }

    private static String clock(Duration d) {
        long s = Math.max(0, d.toSeconds());
        return String.format("%d:%02d", s / 60, s % 60);
    }
}
