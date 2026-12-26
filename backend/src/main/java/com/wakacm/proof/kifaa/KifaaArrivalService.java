package com.wakacm.proof.kifaa;

import com.fasterxml.jackson.databind.JsonNode;
import com.wakacm.exception.BusinessException;
import com.wakacm.proof.LocationProofDtos;
import com.wakacm.proof.LocationProofService;
import java.io.IOException;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Arrivée d'un livreur KIFAA : sur place, la personne envoie sa position GPS du moment et une photo du lieu.
 * MyWakaCM enregistre d'abord sa propre preuve (lien 72 h), puis la transmet directement au serveur KIFAA par une
 * requête signée : ni le livreur ni un tiers ne peut la modifier en route. KIFAA relit ensuite la preuve chez MyWakaCM
 * pour la contrôler. Si KIFAA refuse, la preuve est retirée et sa photo effacée.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class KifaaArrivalService {
    private final KifaaLinkProperties props;
    private final KifaaClient client;
    private final LocationProofService proofs;

    public record RequestInfo(String transactionReference, String supplierName, boolean forCourier, String expiresAt) {}

    public record Sent(String transactionReference, String reference, String status, String address) {}

    public RequestInfo check(String requestToken) {
        KifaaClient.Reply r = call("/arrival-requests/check", Map.of("requestToken", nonNull(requestToken)));
        if (!r.ok()) {
            throw translate(r);
        }
        JsonNode b = r.body();
        return new RequestInfo(b.path("transactionReference").asText(), b.path("supplierName").asText(null),
                b.path("forCourier").asBoolean(), b.path("expiresAt").asText(null));
    }

    public Sent submit(Long userId, String requestToken, double lat, double lon, Double accuracyM, Boolean mocked,
                       MultipartFile photo, String language) {
        // Lien vérifié avant d'enregistrer quoi que ce soit.
        check(requestToken);
        LocationProofDtos.Created created = proofs.create(userId, lat, lon, accuracyM, mocked, photo, language);
        try {
            LocationProofService.Snapshot snap = proofs.snapshot(created.token());
            LocationProofDtos.View v = snap.view();
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("requestToken", requestToken);
            body.put("proofToken", created.token());
            body.put("reference", v.reference());
            body.put("lat", v.lat());
            body.put("lon", v.lon());
            body.put("accuracyM", v.accuracyM());
            body.put("mocked", v.mocked());
            body.put("address", v.address());
            body.put("takenAt", v.takenAt().toString());
            body.put("courierName", v.person());
            body.put("photoBase64", Base64.getEncoder().encodeToString(snap.photo()));
            body.put("photoSha256", KifaaSignature.sha256Hex(snap.photo()));
            KifaaClient.Reply r = call("/arrivals", body);
            if (!r.ok()) {
                throw translate(r);
            }
            return new Sent(r.body().path("transactionReference").asText(v.reference()), v.reference(),
                    r.body().path("status").asText("REVIEW"), v.address());
        } catch (RuntimeException e) {
            proofs.revoke(userId, created.id());
            throw e;
        }
    }

    private KifaaClient.Reply call(String path, Object body) {
        if (!props.ready()) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "KIFAA_UNAVAILABLE");
        }
        try {
            return client.post(path, body);
        } catch (IOException e) {
            log.info("KIFAA injoignable ({}).", e.getClass().getSimpleName());
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "KIFAA_UNAVAILABLE");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "KIFAA_UNAVAILABLE");
        }
    }

    private static BusinessException translate(KifaaClient.Reply r) {
        String code = r.code();
        log.info("KIFAA a refusé l'arrivée : {} {}", r.status(), code);
        if ("ARRIVAL_REQUEST_INVALID".equals(code) || r.status() == 404) {
            return BusinessException.notFound("KIFAA_LINK_INVALID");
        }
        if ("INVALID_TRANSACTION_STATE".equals(code)) {
            return BusinessException.conflict("KIFAA_DELIVERY_CLOSED");
        }
        if ("POSITION_NOT_PRECISE".equals(code) || "POSITION_INVALID".equals(code)) {
            return BusinessException.badRequest(code);
        }
        if (r.status() >= 400 && r.status() < 500 && r.status() != 401) {
            return BusinessException.badRequest("KIFAA_REJECTED");
        }
        return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "KIFAA_UNAVAILABLE");
    }

    private static String nonNull(String s) {
        return s == null ? "" : s;
    }
}
