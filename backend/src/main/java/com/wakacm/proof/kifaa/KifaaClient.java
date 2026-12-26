package com.wakacm.proof.kifaa;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Component;

/** Appels signés vers KIFAA. */
@Component
public class KifaaClient {

    public record Reply(int status, JsonNode body) {
        public boolean ok() {
            return status >= 200 && status < 300;
        }

        public String code() {
            return body == null ? null : body.path("code").asText(null);
        }
    }

    private final KifaaLinkProperties props;
    private final ObjectMapper json;
    private final HttpClient http;

    public KifaaClient(KifaaLinkProperties props, ObjectMapper json) {
        this.props = props;
        this.json = json;
        this.http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(8)).build();
    }

    /** {@code relative} : chemin sous /integrations/wakacm, ex. "/arrivals". */
    public Reply post(String relative, Object payload) throws IOException, InterruptedException {
        byte[] body = json.writeValueAsBytes(payload);
        URI uri = URI.create(props.apiUrl().replaceAll("/+$", "") + "/integrations/wakacm" + relative);
        long ts = Instant.now().getEpochSecond();
        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(props.timeoutSeconds()))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .header(KifaaSignature.TIMESTAMP_HEADER, Long.toString(ts))
                .header(KifaaSignature.SIGNATURE_HEADER, KifaaSignature.sign(props.sharedSecret(), ts, "POST", uri.getRawPath(), body))
                .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                .build();
        HttpResponse<byte[]> res = http.send(req, HttpResponse.BodyHandlers.ofByteArray());
        JsonNode node = null;
        try {
            node = res.body() == null || res.body().length == 0 ? null : json.readTree(res.body());
        } catch (IOException ignored) {
            // corps non JSON (proxy, page d'erreur) : seul le statut compte
        }
        return new Reply(res.statusCode(), node);
    }
}
