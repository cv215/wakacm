package com.wakacm.common;

import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

/**
 * Stockage objet compatible S3 (Cloudflare R2, AWS S3, Backblaze B2, MinIO…) pour les photos. Actif seulement si
 * {@code WAKACM_S3_BUCKET} est définie ; sinon les photos restent dans PostgreSQL comme avant.
 *
 * <p>Variables : WAKACM_S3_BUCKET, WAKACM_S3_ENDPOINT (ex. https://&lt;compte&gt;.r2.cloudflarestorage.com, vide pour
 * AWS), WAKACM_S3_REGION (auto pour R2), WAKACM_S3_ACCESS_KEY, WAKACM_S3_SECRET_KEY.
 */
@Slf4j
@Component
public class ObjectStore {
    private final S3Client client;
    private final String bucket;

    public ObjectStore(@Value("${wakacm.s3.bucket:}") String bucket, @Value("${wakacm.s3.endpoint:}") String endpoint,
                       @Value("${wakacm.s3.region:auto}") String region,
                       @Value("${wakacm.s3.access-key:}") String accessKey,
                       @Value("${wakacm.s3.secret-key:}") String secretKey) {
        this.bucket = bucket;
        if (bucket.isBlank()) {
            this.client = null;
            return;
        }
        var builder = S3Client.builder()
                .httpClient(UrlConnectionHttpClient.create())
                .region(Region.of(region.isBlank() ? "auto" : region))
                // Adresses « hôte/bucket/objet » : comprises par tous les fournisseurs compatibles S3.
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)));
        if (!endpoint.isBlank()) {
            builder.endpointOverride(URI.create(endpoint));
        }
        this.client = builder.build();
        log.info("Stockage objet des photos actif (bucket {}).", bucket);
    }

    public boolean enabled() {
        return client != null;
    }

    public void put(String name, byte[] content) {
        client.putObject(b -> b.bucket(bucket).key(name).contentType("image/jpeg"), RequestBody.fromBytes(content));
    }

    public Optional<byte[]> get(String name) {
        try {
            return Optional.of(client.getObjectAsBytes(b -> b.bucket(bucket).key(name)).asByteArray());
        } catch (NoSuchKeyException e) {
            return Optional.empty();
        }
    }

    public void delete(String name) {
        client.deleteObject(b -> b.bucket(bucket).key(name));
    }

    @PreDestroy
    void close() {
        if (client != null) {
            client.close();
        }
    }
}
