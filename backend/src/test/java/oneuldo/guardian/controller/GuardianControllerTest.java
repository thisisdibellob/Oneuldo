package oneuldo.guardian.controller;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import oneuldo.auth.token.JwtTokenProvider;
import oneuldo.member.domain.Member;
import oneuldo.member.domain.MemberRole;
import oneuldo.member.repository.MemberRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class GuardianControllerTest {
    @Autowired private MockMvc mvc;
    @Autowired private JwtTokenProvider tokens;
    @Autowired private MemberRepository members;
    @Autowired private ObjectMapper mapper;

    private Member member(String name, MemberRole role) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        return members.save(new Member("g-" + suffix, "encoded", name, suffix + "@example.com", role, LocalDate.of(2000, 1, 1)));
    }

    private String bearer(Member m) { return "Bearer " + tokens.createAccessToken(m); }

    private String issue(Member child) throws Exception {
        String body = mvc.perform(post("/api/guardian-links/codes").header("Authorization", bearer(child)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").isString())
                .andExpect(jsonPath("$.expiresAt").isString())
                .andReturn().getResponse().getContentAsString();
        return mapper.readTree(body).path("code").asString();
    }

    private org.springframework.test.web.servlet.ResultActions link(Member guardian, String code) throws Exception {
        return mvc.perform(post("/api/guardians/me/children/link").header("Authorization", bearer(guardian))
                .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"" + code + "\"}"));
    }

    @Test
    void 자녀가_발급한_코드로_연결하고_해제하면_조회가_막힌다() throws Exception {
        Member child = member("지민", MemberRole.CHILD), guardian = member("보호자", MemberRole.PARENT);
        mvc.perform(get("/api/guardians/me/children").header("Authorization", bearer(guardian)))
                .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/guardians/me/children/" + child.getId() + "/reports").header("Authorization", bearer(guardian)))
                .andExpect(status().isForbidden());

        String code = issue(child);
        link(guardian, code.substring(0, 4).toLowerCase() + "-" + code.substring(4)).andExpect(status().isNoContent());

        mvc.perform(get("/api/guardians/me/children").header("Authorization", bearer(guardian)))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(child.getId().toString()))
                .andExpect(jsonPath("$[0].name").value("지민"))
                .andExpect(jsonPath("$[0].linkedAt").isString());
        mvc.perform(get("/api/guardian-links/guardians").header("Authorization", bearer(child)))
                .andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].id").value(guardian.getId().toString()));
        mvc.perform(get("/api/guardians/me/children/" + child.getId() + "/reports").header("Authorization", bearer(guardian)))
                .andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));

        mvc.perform(delete("/api/guardians/me/children/" + child.getId()).header("Authorization", bearer(guardian)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/guardians/me/children").header("Authorization", bearer(guardian))).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/guardians/me/children/" + child.getId() + "/reports").header("Authorization", bearer(guardian)))
                .andExpect(status().isForbidden());
    }

    @Test
    void 코드_오류와_재사용과_역할과_시도_제한을_구분한다() throws Exception {
        Member child = member("지민", MemberRole.CHILD), guardian = member("보호자", MemberRole.PARENT), other = member("다른 보호자", MemberRole.PARENT);
        String code = issue(child);
        link(member("자녀 계정", MemberRole.CHILD), code).andExpect(status().isForbidden());
        link(guardian, code).andExpect(status().isNoContent());
        link(other, code).andExpect(status().isConflict());
        link(guardian, issue(child)).andExpect(status().isConflict()); // already linked
        link(child.getId().equals(guardian.getId()) ? other : member("본인", MemberRole.PARENT), "SHORT").andExpect(status().isBadRequest());

        Member guesser = member("추측", MemberRole.PARENT);
        for (int i = 0; i < 5; i++) link(guesser, "ABCDEFGH").andExpect(status().isBadRequest());
        link(guesser, issue(child)).andExpect(status().isTooManyRequests());
    }

    @Test
    void 새_코드를_받으면_이전_코드는_쓸_수_없다() throws Exception {
        Member child = member("지민", MemberRole.CHILD), guardian = member("보호자", MemberRole.PARENT);
        String first = issue(child);
        issue(child);
        link(guardian, first).andExpect(status().isGone());
    }

    @Test
    void 연결된_자녀의_장보기_기록을_보고서로_돌려주고_배우_플레이는_뺀다() throws Exception {
        Member child = member("지민", MemberRole.PARENT), guardian = member("보호자", MemberRole.PARENT);
        link(guardian, issue(child)).andExpect(status().isNoContent());
        UUID session = UUID.randomUUID(), agentSession = UUID.randomUUID();
        upload(child, play(session, false));
        upload(child, play(agentSession, true));

        mvc.perform(get("/api/guardians/me/children/" + child.getId() + "/reports").header("Authorization", bearer(guardian)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(session.toString()))
                .andExpect(jsonPath("$[0].childId").value(child.getId().toString()))
                .andExpect(jsonPath("$[0].game").value("market"))
                .andExpect(jsonPath("$[0].title").value("우유 사기"))
                .andExpect(jsonPath("$[0].durationSeconds").value(90))
                .andExpect(jsonPath("$[0].status").value("completed"))
                .andExpect(jsonPath("$[0].analysisStatus").value("pending"))
                .andExpect(jsonPath("$[0].result").value("undetermined"))
                .andExpect(jsonPath("$[0].summary").value(""))
                .andExpect(jsonPath("$[0].conditions").value("물품 1종 · 예산 3,000원"))
                .andExpect(jsonPath("$[0].supportCount").value(1))
                .andExpect(jsonPath("$[0].objectives[0].label").value("흰 우유 900mL"))
                .andExpect(jsonPath("$[0].objectives[0].unit").value("개"))
                .andExpect(jsonPath("$[0].objectives[0].achieved").value(true))
                .andExpect(jsonPath("$[0].findings", hasSize(0)))
                .andExpect(jsonPath("$[0].source").value("human"))
                .andExpect(jsonPath("$[0].route.width").value(900))
                .andExpect(jsonPath("$[0].route.fixtures[0].label").value("냉장 식품"))
                .andExpect(jsonPath("$[0].route.points", hasSize(1)))
                .andExpect(jsonPath("$[0].route.actions", hasSize(3)))
                .andExpect(jsonPath("$[0].route.actions[0].kind").value("shelf-opened"))
                .andExpect(jsonPath("$[0].route.actions[0].positionSource").value("recorded"))
                .andExpect(jsonPath("$[0].route.actions[1].kind").value("item-added"))
                .andExpect(jsonPath("$[0].route.actions[1].positionSource").value("last-known"))
                .andExpect(jsonPath("$[0].route.actions[2].kind").value("staff-talked"));
    }

    @Autowired private oneuldo.behaviorlog.repository.BehaviorLogRepository logs;
    @Autowired private oneuldo.behaviorlog.analysis.repository.AiBehaviorAnalysisRepository analyses;
    @Autowired private oneuldo.behaviorlog.profile.repository.AiUserProfileRepository profiles;

    @Test
    void 준비된_분석은_이_플레이의_근거만_골라_보여준다() throws Exception {
        Member child = member("지민", MemberRole.PARENT), guardian = member("보호자", MemberRole.PARENT);
        link(guardian, issue(child)).andExpect(status().isNoContent());
        UUID session = UUID.randomUUID();
        upload(child, play(session, false));
        var shelf = logs.findAllByMemberIdAndSessionIdOrderByEventSequence(child.getId(), session).stream()
                .filter(e -> "SHOP.SHELF_OPENED".equals(e.getEventCode())).findFirst().orElseThrow();
        UUID otherEvent = UUID.randomUUID();
        var plan = new oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysis.PracticePlan(List.of("f1"), "냉장 매대를 다시 찾아보기", "근거", 1, 1, "LOW", "LOW", "STANDARD", List.of());
        var analysis = new oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysis("전체 요약",
                List.of(new oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysis.Finding("f1", "WAYFINDING", "냉장 매대를 열었어요.", "목표 매대를 찾았어요.", List.of("우연일 수 있어요."), List.of(shelf.getId()), "매대 이름을 먼저 보여 주기"),
                        new oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysis.Finding("f2", "OTHER", "다른 플레이", "다른 해석", List.of(), List.of(otherEvent), "없음")),
                List.of(new oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysis.SessionAssessment(session, "SUCCESS", "목록의 우유를 담고 계산했어요.", List.of(shelf.getId()))),
                List.of("한 번의 관찰이에요."), plan);
        var run = analyses.save(new oneuldo.behaviorlog.analysis.domain.AiBehaviorAnalysisRun(child.getId(), UUID.randomUUID(), "READY",
                "p", "e", "qwen", "s", "i", List.of(), analysis, null, 1, 6));
        profiles.save(new oneuldo.behaviorlog.profile.domain.AiUserProfile(child.getId(), 1, null, run.getId(), run.getDatasetId(), session,
                "READY", "p", "qwen", "s", "i", List.of(), analysis, null, 1));

        mvc.perform(get("/api/guardians/me/children/" + child.getId() + "/reports").header("Authorization", bearer(guardian)))
                .andExpect(jsonPath("$[0].analysisStatus").value("ready"))
                .andExpect(jsonPath("$[0].result").value("achieved"))
                .andExpect(jsonPath("$[0].summary").value("목록의 우유를 담고 계산했어요."))
                .andExpect(jsonPath("$[0].findings", hasSize(1)))
                .andExpect(jsonPath("$[0].findings[0].evidence").value("매대 열기 (0:20)"))
                .andExpect(jsonPath("$[0].findings[0].evidenceEventIds[0]").value(shelf.getId().toString()))
                .andExpect(jsonPath("$[0].nextPractice").value("냉장 매대를 다시 찾아보기"))
                .andExpect(jsonPath("$[0].uncertainties[0]").value("한 번의 관찰이에요."))
                .andExpect(jsonPath("$[0].analysisCreatedAt").isString());
    }

    private void upload(Member child, String batch) throws Exception {
        mvc.perform(post("/api/behavior-logs/batches")
                        .header("Authorization", bearer(child)).contentType(MediaType.APPLICATION_JSON).content(batch))
                .andExpect(status().isOk());
    }

    private String play(UUID session, boolean agent) {
        UUID task = UUID.randomUUID();
        String geometry = "{\\\"world\\\":{\\\"width\\\":900,\\\"height\\\":1000},\\\"shelves\\\":{\\\"fresh\\\":{\\\"x\\\":100,\\\"y\\\":200,\\\"width\\\":120,\\\"height\\\":40}},"
                + "\\\"checkouts\\\":[{\\\"id\\\":\\\"checkout\\\",\\\"rect\\\":{\\\"x\\\":600,\\\"y\\\":800,\\\"width\\\":80,\\\"height\\\":40}}],"
                + "\\\"entrance\\\":{\\\"gate\\\":{\\\"x\\\":400,\\\"y\\\":950,\\\"width\\\":100,\\\"height\\\":20}},\\\"exit\\\":{\\\"x\\\":800,\\\"y\\\":960}}";
        String marker = agent ? ",\"controlSource\":\"AGENT\"" : "";
        List<String> events = new ArrayList<>();
        events.add(event(session, task, 1, "SHOP.SESSION_STARTED", "2026-11-20T10:00:00Z",
                "\"budgetAmount\":3000,\"marketContent\":{\"objectiveConstraints\":[{\"productId\":\"milk\",\"quantity\":1,\"label\":\"흰 우유 900mL 1개\"}],"
                        + "\"sceneSnapshot\":{\"mission\":{\"title\":\"우유 사기\",\"budget\":3000,\"objectives\":[{\"productId\":\"milk\",\"quantity\":1}]},"
                        + "\"startingConditions\":{\"geometry\":\"" + geometry + "\"}}" + marker + "}", ""));
        events.add(event(session, task, 2, "SHOP.MOVEMENT_SAMPLED", "2026-11-20T10:00:10Z", "\"x\":150,\"y\":260" + content(marker), ""));
        events.add(event(session, task, 3, "SHOP.SHELF_OPENED", "2026-11-20T10:00:20Z", "\"x\":160,\"y\":250,\"stationId\":\"fresh\"" + content(marker), ""));
        events.add(event(session, task, 4, "SHOP.QUANTITY_CHANGED", "2026-11-20T10:00:30Z", "\"itemId\":\"milk\",\"quantityBefore\":0,\"quantityAfter\":1" + content(marker), ""));
        events.add(event(session, task, 5, "SHOP.STAFF_HELP_REQUESTED", "2026-11-20T10:00:40Z", "\"x\":300,\"y\":500" + content(marker), ""));
        events.add(event(session, task, 6, "SHOP.SESSION_ENDED", "2026-11-20T10:01:30Z",
                "\"marketContent\":{\"cart\":{\"milk\":1},\"objectiveProgress\":[{\"productId\":\"milk\",\"requiredQuantity\":1,\"selectedQuantity\":1}]" + marker + "}",
                ",\"sessionEnd\":{\"reason\":\"FLOW_FINISHED\"}"));
        return "{\"batchId\":\"" + UUID.randomUUID() + "\",\"events\":[" + String.join(",", events) + "]}";
    }

    private static String content(String marker) { return marker.isEmpty() ? "" : ",\"marketContent\":{" + marker.substring(1) + "}"; }

    private static String event(UUID session, UUID task, int seq, String code, String at, String payload, String extra) {
        return """
                {"metadata":{"clientEventId":"%s","eventSequence":%d,"eventSchemaVersion":"behavior-event-v1","appVersion":"1.0.0",
                  "contentVersion":"market-micro-behavior-v1","offlineQueued":false,"occurredAt":"%s"},
                 "identity":{"sessionId":"%s"},
                 "task":{"gameId":"MARKET_SIMULATION","taskId":"%s","taskVersion":"market-micro-behavior-v1","difficulty":1,
                  "scenarioVariant":"BASELINE","evidenceContext":"TRAINING_TASK"},
                 "action":{"eventCode":"%s","microActionId":"%s","stepOrder":%d},
                 "accessibility":{"instructionMode":"TEXT","textLevel":"STANDARD","audioEnabled":false,"symbolSupport":true,"controllerMode":"TOUCH"},
                 "payload":{"type":"SHOPPING",%s}%s}
                """.formatted(UUID.randomUUID(), seq, at, session, task, code, code.replace("SHOP.", ""), seq, payload, extra);
    }
}
