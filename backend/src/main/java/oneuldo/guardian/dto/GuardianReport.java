package oneuldo.guardian.dto;

import java.time.Instant;
import java.util.List;

/**
 * One play shown to a guardian. Field names and allowed values follow guardian-app/docs/API.md (Report) and are
 * checked by guardian-app/src/api.ts parseReport. While an analysis is not ready, summary/findings stay empty and
 * nothing is invented.
 */
public record GuardianReport(
        String id,
        String childId,
        String game,                 // market | bus | library
        String title,
        Instant completedAt,
        long durationSeconds,
        String status,               // completed | stopped
        String analysisStatus,       // ready | pending | failed
        String result,               // achieved | partial | undetermined
        String summary,
        String conditions,
        int supportCount,
        List<Objective> objectives,
        List<Finding> findings,
        String nextPractice,
        List<String> uncertainties,
        Route route,                 // null when the play has no recorded layout
        Instant analysisCreatedAt,
        String source                // always "human": agent/persona plays are excluded
) {
    public record Objective(String label, int quantity, String unit, boolean achieved) {}

    public record Finding(String id, String observation, String interpretation, String evidence,
                          List<String> evidenceEventIds, String suggestedSupport, List<String> alternativeExplanations) {}

    public record Route(double width, double height, double durationSeconds,
                        List<Fixture> fixtures, List<Point> points, List<Action> actions) {}

    public record Fixture(String id, double x, double y, double width, double height, String label, String kind) {}

    public record Point(double x, double y, double elapsedSeconds, int segment) {}

    public record Action(String id, double x, double y, double elapsedSeconds, int segment,
                         String kind, String label, String positionSource) {}
}
