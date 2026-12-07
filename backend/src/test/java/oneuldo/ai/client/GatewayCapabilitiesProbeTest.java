package oneuldo.ai.client;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import oneuldo.ai.config.OllamaProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;

/** A slow or dropped /api/limits probe must not push analysis back to the model-authored station format. */
class GatewayCapabilitiesProbeTest {
    private static final String LIMITS = """
            {"model":"qwen3.6:27b-q4_K_M","sourceBoundSchemas":true,"compactSourceSchemas":true,
             "citationPoolSchemas":true,"groundedTextPatchSchemas":true,"groundedTextPatchSchemaVersion":3,
             "concretePracticeSchemas":true,"concretePracticeSchemaVersion":2,"parallelism":1,"maxPerKey":1}
            """;
    private HttpServer server;

    @AfterEach void stop() { if (server != null) server.stop(0); }

    private RestOllamaChatClient client(AtomicBoolean up, AtomicInteger probes) throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/limits", exchange -> {
            probes.incrementAndGet();
            byte[] body = (up.get() ? LIMITS : "{}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(up.get() ? 200 : 503, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        String url = "http://127.0.0.1:" + server.getAddress().getPort();
        var properties = new OllamaProperties(url, "qwen3.6:27b-q4_K_M", 8192,
                Duration.ofMinutes(15), Duration.ofMinutes(10), 8, "10m");
        return new RestOllamaChatClient(RestClient.builder().baseUrl(url).build(), properties);
    }

    @Test void keepsLastReportedCapabilitiesWhenALaterProbeFails() throws Exception {
        var up = new AtomicBoolean(true); var probes = new AtomicInteger();
        var client = client(up, probes);
        assertThat(client.supportsCompactSourceSchemas()).isTrue();
        assertThat(client.supportsConcretePracticeSchemas()).isTrue();

        up.set(false);
        client.expireCapabilities();
        assertThat(client.supportsCompactSourceSchemas()).isTrue();
        assertThat(client.supportsConcretePracticeSchemas()).isTrue();
        assertThat(probes.get()).isEqualTo(2);
    }

    @Test void cachesASuccessfulProbeInsteadOfAskingEveryCall() throws Exception {
        var probes = new AtomicInteger();
        var client = client(new AtomicBoolean(true), probes);
        for (int i = 0; i < 5; i++) assertThat(client.supportsCompactSourceSchemas()).isTrue();
        assertThat(probes.get()).isEqualTo(1);
    }

    @Test void withoutAnyReportFallsBackToFixedSchemaCompatibility() throws Exception {
        var client = client(new AtomicBoolean(false), new AtomicInteger());
        assertThat(client.supportsCompactSourceSchemas()).isFalse();
        assertThat(client.supportsSourceSchemas()).isFalse();
    }

    @Test void probeWaitsLongerThanTheSchoolLinkConnectDelay() {
        // jh-server -> school TCP connects were measured at 4-15 s on 2026-12-02.
        assertThat(RestOllamaChatClient.PROBE_CONNECT_TIMEOUT).isGreaterThanOrEqualTo(Duration.ofSeconds(15));
    }
}
