package com.wakacm.proof.kifaa;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.InvalidKeyException;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Signature des requêtes vers KIFAA (identique côté KIFAA) :
 * hex(HMAC-SHA256(secret, horodatage + "\n" + MÉTHODE + "\n" + chemin + "\n" + sha256hex(corps))).
 */
public final class KifaaSignature {
    public static final String TIMESTAMP_HEADER = "X-Kifaa-Timestamp";
    public static final String SIGNATURE_HEADER = "X-Kifaa-Signature";

    private KifaaSignature() {}

    public static String sign(String secret, long timestamp, String method, String path, byte[] body) {
        String payload = timestamp + "\n" + method.toUpperCase() + "\n" + path + "\n" + sha256Hex(body == null ? new byte[0] : body);
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException(e);
        }
    }

    public static String sha256Hex(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
