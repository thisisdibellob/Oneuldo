package oneuldo.behaviorlog.personalization.service;

import java.util.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import static org.assertj.core.api.Assertions.*;

class AdaptiveQuestProgressionTest {
    final JsonMapper mapper=JsonMapper.builder().findAndAddModules().build();
    final MarketAiQuestValidator validator=new MarketAiQuestValidator();
    final AdaptiveMarketQuestService service=new AdaptiveMarketQuestService(null,null,null,null,null,validator,new AdaptiveQuestContract(mapper,validator),null,mapper);
    ObjectNode task(){return (ObjectNode)service.schema();}
    ObjectNode evidence(ObjectNode task){var result=mapper.createObjectNode();result.putArray("recordedTasks").addObject().set("mission",task);return result;}
    ObjectNode review(boolean same,String support,boolean implemented){return (ObjectNode)mapper.createObjectNode().set("progressionCheck",mapper.createObjectNode().put("sameMechanics",same).put("supportChange",support).put("questionImplemented",implemented).put("explanation","실제 목표와 지원을 대조했습니다"));}

    @Test void identical_task_is_rejected_even_when_title_reason_and_objective_order_change(){
        var previous=task();var next=task();next.put("title","새 제목");next.put("adaptationSummary","다양한 카테고리 관찰");
        var items=next.putArray("objectives");items.add(previous.path("objectives").get(1));items.add(previous.path("objectives").get(0));
        assertThatThrownBy(()->AdaptiveQuestProgression.rejectExactRepeat(mapper,evidence(previous),next))
            .isInstanceOf(MarketQuestValidationException.class).satisfies(e->assertThat(((MarketQuestValidationException)e).details().get("code")).isEqualTo("UNCHANGED_RECOMMENDATION"));
    }
    @Test void latest_actual_task_outranks_old_mission_and_prior_ai_reasons(){
        var old=task();var current=task();current.put("budget",9000);
        var source=evidence(old);source.withArray("recordedTasks").addObject().set("mission",current);
        assertThat(AdaptiveQuestProgression.latestMission(source)).isEqualTo(current);
        assertThatThrownBy(()->AdaptiveQuestProgression.rejectExactRepeat(mapper,source,current)).isInstanceOf(MarketQuestValidationException.class);
    }
    @Test void budget_only_repeat_is_rejected_even_with_more_headroom(){
        var previous=task();var next=task();next.put("budget",previous.path("budget").asInt()+4000);
        assertThat(AdaptiveQuestProgression.comparison(mapper,evidence(previous),next).path("budgetOnlyChange").asBoolean()).isTrue();
        assertThatThrownBy(()->AdaptiveQuestProgression.rejectExactRepeat(mapper,evidence(previous),next)).isInstanceOf(MarketQuestValidationException.class);
        next.putArray("briefing").add("동일한 안내를 바꾸어 말해요");
        assertThat(AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(false,"UNCHANGED",true))).hasSize(1);
        assertThat(AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(false,"INCREASED",true))).isEmpty();
    }
    @Test void real_product_or_environment_change_is_visible_in_literal_comparison(){
        var previous=task();var next=task();((ObjectNode)next.path("objectives").get(1)).put("productId","water");
        var result=AdaptiveQuestProgression.comparison(mapper,evidence(previous),next);
        assertThat(result.path("sameMechanics").asBoolean()).isFalse();assertThat(result.path("changedMechanics").toString()).contains("/objectives");
        assertThat(AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(false,"UNCHANGED",true))).isEmpty();
    }
    @Test void paraphrased_identical_support_cannot_authorize_repeat(){
        var previous=task();var next=task();next.putArray("briefing").add("문장만 다르게 표현했어요");
        AdaptiveQuestProgression.rejectExactRepeat(mapper,evidence(previous),next);
        assertThat(AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(true,"UNCHANGED",true))).hasSize(1);
    }
    @Test void supported_practice_or_support_fading_can_keep_the_same_purchase_conditions(){
        var previous=task();var next=task();next.putArray("briefing").add("목표 상품과 수량만 확인해요");
        assertThat(AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(true,"REDUCED",true))).isEmpty();
        assertThat(AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(true,"INCREASED",true))).isEmpty();
    }
    @Test void an_unimplemented_question_identifies_the_condition_repair_scope() {
        var previous=task();((ObjectNode)previous.at("/runtimePlan/environment")).put("employeeCount",1);
        var next=previous.deepCopy();((ObjectNode)next.at("/runtimePlan/environment")).put("employeeCount",2);
        var issues=AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(false,"UNCHANGED",false));
        assertThat(issues).hasSize(1);
        assertThat(issues.get(0).get("code")).isEqualTo("PRACTICE_CONDITIONS_NOT_IMPLEMENTED");
    }
    @Test void changed_task_still_must_implement_the_observation_question(){
        var previous=task();var next=task();next.put("budget",8000);
        assertThat(AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(false,"UNCHANGED",false))).hasSize(1);
        assertThatThrownBy(()->AdaptiveQuestProgression.reviewIssues(mapper,evidence(previous),next,review(true,"UNCHANGED",true))).isInstanceOf(MarketQuestValidationException.class);
    }
    @Test void generation_template_does_not_preselect_two_products_or_fixed_world_settings(){
        var template=service.generationSchema(2,3);
        assertThat(template.path("objectives").asString()).contains("exactly 3").doesNotContain("milk").doesNotContain("banana");
        assertThat(template.at("/runtimePlan/environment/employeeCount").isString()).isTrue();
        assertThat(template.at("/environmentPlan/shelfOrder").isString()).isTrue();
        assertThat(template.path("difficulty").asInt()).isEqualTo(2);
    }
    @Test void category_variety_plan_requires_a_new_goal_category_not_just_a_budget_or_shelf_change(){
        var plan=mapper.createObjectNode();plan.putArray("reasonCodes").add("EXPLORE_CATEGORY_VARIETY");
        var previous=task();var next=task();next.put("budget",8000);
        assertThatThrownBy(()->AdaptiveQuestProgression.requirePlannedVariety(plan,evidence(previous),next)).isInstanceOf(MarketQuestValidationException.class);
        ((ObjectNode)next.path("objectives").get(1)).put("productId","water");
        AdaptiveQuestProgression.requirePlannedVariety(plan,evidence(previous),next);
    }
    @Test void previous_actual_three_identical_recommendations_are_now_blocked() throws Exception {
        var base=java.nio.file.Path.of("../output/adaptive-five-persona-20261012/auditor/sessions");
        org.junit.jupiter.api.Assumptions.assumeTrue(java.nio.file.Files.exists(base));
        var ids=List.of("a47a3b0b-32b8-422b-8d6a-074ce8e8d771","a3c55e4d-baa0-4e2e-a0de-234caa786bbe","9ec324f3-9d95-45fa-9923-d23c682b4280");
        for(int n=1;n<ids.size();n++) {
            var previous=(ObjectNode)mapper.readTree(java.nio.file.Files.readString(base.resolve(ids.get(n-1)).resolve("scene.json"))).path("mission");
            var next=(ObjectNode)mapper.readTree(java.nio.file.Files.readString(base.resolve(ids.get(n)).resolve("scene.json"))).path("mission");
            assertThatThrownBy(()->AdaptiveQuestProgression.rejectExactRepeat(mapper,evidence(previous),next)).isInstanceOf(MarketQuestValidationException.class);
        }
    }

    // Latest play facts only: a checkout that held exactly the goal rotates that item out of the next task.
    oneuldo.behaviorlog.analysis.domain.BehaviorAnalysisInput played(String... sessions){
        var root=mapper.createObjectNode().put("schemaVersion","t").put("sessionCount",sessions.length).put("eventCount",0);
        var list=root.putArray("sessions");
        for(String json:sessions)list.add(mapper.readTree(json));
        return mapper.treeToValue(root,oneuldo.behaviorlog.analysis.domain.BehaviorAnalysisInput.class);
    }
    String session(String objectives,String cart){
        String start="{\"sequence\":1,\"elapsedFromSessionStartMs\":0,\"action\":{\"eventCode\":\"SHOP.SESSION_STARTED\"},\"payload\":{\"type\":\"SHOPPING\",\"marketContent\":{\"sceneSnapshot\":{\"mission\":{\"objectives\":"+objectives+"}}}}}";
        String submit=cart==null?"":",{\"sequence\":2,\"elapsedFromSessionStartMs\":1000,\"action\":{\"eventCode\":\"SHOP.CHECKOUT_SUBMITTED\"},\"payload\":{\"type\":\"SHOPPING\",\"marketContent\":{\"cart\":"+cart+"}}}";
        return "{\"sessionId\":\""+UUID.randomUUID()+"\",\"events\":["+start+submit+"]}";
    }
    ObjectNode goals(String... ids){var c=mapper.createObjectNode();var a=c.putArray("objectives");for(String id:ids)a.addObject().put("productId",id).put("quantity",1);return c;}
    static final String MILK_BANANA="[{\"productId\":\"milk\",\"quantity\":1},{\"productId\":\"banana\",\"quantity\":1}]";

    @Test void exactly_bought_goals_must_be_replaced_including_other_sizes_of_the_same_item(){
        var solved=AdaptiveQuestProgression.solvedGoalProducts(mapper,played(session(MILK_BANANA,"{\"milk\":1,\"banana\":1}")));
        assertThat(solved).containsExactly("milk","banana");
        assertThatThrownBy(()->AdaptiveQuestProgression.requireSolvedGoalsReplaced(solved,goals("milk-small","apple")))
            .isInstanceOf(MarketQuestValidationException.class)
            .satisfies(e->assertThat(((MarketQuestValidationException)e).details()).containsEntry("code","SOLVED_GOAL_NOT_REPLACED").containsEntry("repeatedProductIds",List.of("milk-small")));
        assertThatThrownBy(()->AdaptiveQuestProgression.requireSolvedGoalsReplaced(solved,goals("water","banana-single"))).isInstanceOf(MarketQuestValidationException.class);
        AdaptiveQuestProgression.requireSolvedGoalsReplaced(solved,goals("water","apple"));
        var context=AdaptiveQuestProgression.solvedGoalContext(mapper,solved);
        assertThat(context.path("products").get(0).path("sameItemOtherSizes").toString()).contains("milk-small","milk-large");
        assertThat(context.path("rule").asString()).contains("not a mastery");
    }
    @Test void wrong_size_wrong_count_or_an_extra_size_keeps_that_goal_available(){
        assertThat(AdaptiveQuestProgression.solvedGoalProducts(mapper,played(session(MILK_BANANA,"{\"milk-small\":1,\"banana\":1}")))).containsExactly("banana");
        assertThat(AdaptiveQuestProgression.solvedGoalProducts(mapper,played(session(MILK_BANANA,"{\"milk\":2,\"banana\":1}")))).containsExactly("banana");
        assertThat(AdaptiveQuestProgression.solvedGoalProducts(mapper,played(session(MILK_BANANA,"{\"milk\":1,\"milk-small\":1,\"banana\":1}")))).containsExactly("banana");
    }
    @Test void only_the_latest_played_task_counts_and_an_unsubmitted_play_rotates_nothing(){
        assertThat(AdaptiveQuestProgression.solvedGoalProducts(mapper,played(session(MILK_BANANA,"{\"milk\":1,\"banana\":1}"),session(MILK_BANANA,null)))).isEmpty();
        AdaptiveQuestProgression.requireSolvedGoalsReplaced(List.of(),goals("milk","banana"));
    }
    @Test void an_accepted_alternative_counts_toward_the_goal(){
        String apples="[{\"productId\":\"apple\",\"quantity\":2,\"acceptedProductIds\":[\"apple\",\"apple-green\"]}]";
        assertThat(AdaptiveQuestProgression.solvedGoalProducts(mapper,played(session(apples,"{\"apple-green\":2}")))).containsExactly("apple");
    }

    @Test void analysis_and_profile_plans_see_exact_goals_and_may_name_other_scene_products(){
        String scene="{\"sequence\":1,\"elapsedFromSessionStartMs\":0,\"action\":{\"eventCode\":\"SHOP.SESSION_STARTED\"},\"payload\":{\"type\":\"SHOPPING\",\"marketContent\":{\"sceneSnapshot\":{\"mission\":{\"objectives\":"+MILK_BANANA+"},\"products\":[{\"id\":\"milk\"},{\"id\":\"milk-small\"},{\"id\":\"banana\"},{\"id\":\"eggs\"},{\"id\":\"water\"}]}}}}";
        String submit="{\"sequence\":2,\"elapsedFromSessionStartMs\":1000,\"action\":{\"eventCode\":\"SHOP.CHECKOUT_SUBMITTED\"},\"payload\":{\"type\":\"SHOPPING\",\"marketContent\":{\"cart\":{\"milk\":1,\"banana\":1}}}}";
        JsonNode input=mapper.valueToTree(played("{\"sessionId\":\""+UUID.randomUUID()+"\",\"events\":["+scene+","+submit+"]}"));
        assertThat(SkillTransferRules.exactGoalsOfLatestInput(input)).containsExactly("milk","banana");
        assertThat(SkillTransferRules.latestSceneProductIds(input)).containsExactly("milk","milk-small","banana","eggs","water");
        var source=mapper.createObjectNode();
        oneuldo.behaviorlog.analysis.service.PracticeDesignContract.attach(mapper,source,input);
        var context=source.path(oneuldo.behaviorlog.analysis.service.PracticeDesignContract.EXACT_GOALS_FIELD);
        assertThat(context.path("otherSceneProducts").findValuesAsString("productId")).containsExactly("eggs","water");
        assertThat(context.path("rule").asString()).contains("숙달·능력 판정이 아니");
        source.put(oneuldo.behaviorlog.analysis.service.PracticeDesignContract.FIELD,oneuldo.behaviorlog.analysis.service.PracticeDesignContract.VERSION);
        source.remove("practiceProductSources");
        var analysis=mapper.createObjectNode();analysis.putObject("practicePlan").put("goal","달걀 1팩과 생수 1병을 담아 제출한다").put("itemCount",2)
            .put("rationale","변경: 우유·바나나→달걀·생수 안내: 냉장 식품 매대를 열어 달걀을 고르고 음료 매대를 열어 생수를 담은 뒤 장바구니를 확인합니다. 달성: 달걀 1팩과 생수 1병 제출 확인: 매대 선택 확인");
        var codes=oneuldo.behaviorlog.analysis.service.PracticeDesignContract.inspect(analysis,source).stream().map(v->v.code()).toList();
        assertThat(codes).doesNotContain("CONCRETE_PRODUCT_QUANTITY_REQUIRED");
        source.remove(oneuldo.behaviorlog.analysis.service.PracticeDesignContract.EXACT_GOALS_FIELD);
        assertThat(oneuldo.behaviorlog.analysis.service.PracticeDesignContract.inspect(analysis,source).stream().map(v->v.code()).toList()).contains("CONCRETE_PRODUCT_QUANTITY_REQUIRED");
    }
}
