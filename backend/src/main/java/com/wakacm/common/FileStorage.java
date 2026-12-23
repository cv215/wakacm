package com.wakacm.common;

import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Iterator;
import java.util.List;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import software.amazon.awssdk.core.exception.SdkException;
import java.util.Set;
import java.util.UUID;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.dao.DataAccessException;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Stockage des photos. Chaque image est décodée puis réencodée en JPEG : un fichier piégé est rejeté et les
 * métadonnées (dont la position GPS de l'appareil) disparaissent. Le nom d'origine n'est jamais utilisé.
 *
 * <p>Les photos sont gardées dans la base (table stored_files) : le disque d'un hébergeur gratuit est effacé à chaque
 * redémarrage, la base non. Une photo encore présente seulement sur le disque (avant ce changement) est relue, puis
 * recopiée en base.
 */
@Slf4j
@Component
public class FileStorage {
    private static final int MAX_SIDE = 1600;
    private static final long MAX_PIXELS = 40_000_000;
    /** Qualité JPEG : à 0,82 la différence ne se voit pas, et une photo pèse environ 200 Ko. */
    private static final float QUALITY = 0.82f;
    private static final Set<String> FORMATS = Set.of("jpeg", "png");

    private final Path directory;
    private final JdbcTemplate jdbc;
    private final ObjectStore objects;

    public FileStorage(WakacmProperties properties, JdbcTemplate jdbc, ObjectStore objects) {
        this.jdbc = jdbc;
        this.objects = objects;
        try {
            this.directory = Files.createDirectories(Path.of(properties.uploadDir()).toAbsolutePath().normalize());
        } catch (IOException e) {
            throw new UncheckedIOException("Dossier WAKACM_UPLOAD_DIR inaccessible", e);
        }
    }

    public String storeImage(MultipartFile file) {
        try {
            BufferedImage image = decode(file.getBytes());
            String name = UUID.randomUUID() + ".jpg";
            save(name, jpeg(normalize(image)));
            return name;
        } catch (IOException e) {
            throw BusinessException.badRequest("IMAGE_INVALID");
        }
    }

    public Resource load(String name) {
        if (objects.enabled()) {
            try {
                Optional<byte[]> object = objects.get(name);
                if (object.isPresent()) {
                    return new ByteArrayResource(object.get());
                }
            } catch (SdkException e) {
                log.warn("Stockage objet injoignable ({}) : lecture en base.", e.getClass().getSimpleName());
            }
        }
        List<byte[]> stored = jdbc.query("SELECT content FROM stored_files WHERE name = ?",
                (rs, n) -> rs.getBytes(1), name);
        if (!stored.isEmpty()) {
            return new ByteArrayResource(stored.get(0));
        }
        Path path = directory.resolve(name).normalize();
        if (!path.startsWith(directory) || !Files.isRegularFile(path)) {
            throw BusinessException.notFound("PHOTO_NOT_FOUND");
        }
        try {
            byte[] content = Files.readAllBytes(path);
            try {
                save(name, content);
            } catch (DataAccessException e) {
                // Lecture dans une transaction en lecture seule : la copie en base se fera à une prochaine écriture.
            }
            return new ByteArrayResource(content);
        } catch (IOException e) {
            throw BusinessException.notFound("PHOTO_NOT_FOUND");
        }
    }

    public void delete(String name) {
        if (objects.enabled()) {
            objects.delete(name);
        }
        jdbc.update("DELETE FROM stored_files WHERE name = ?", name);
        try {
            Files.deleteIfExists(directory.resolve(name).normalize());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Stockage objet s'il est configuré (la base reste légère), sinon PostgreSQL. */
    private void save(String name, byte[] content) {
        if (objects.enabled()) {
            try {
                objects.put(name, content);
                return;
            } catch (SdkException e) {
                // Le stockage objet ne répond pas : la photo n'est pas perdue, elle va en base.
                log.warn("Stockage objet injoignable ({}) : photo gardée en base.", e.getClass().getSimpleName());
            }
        }
        jdbc.update("INSERT INTO stored_files (name, content, created_at) VALUES (?, ?, ?) ON CONFLICT (name) DO NOTHING",
                name, content, OffsetDateTime.ofInstant(Instant.now(), ZoneOffset.UTC));
    }

    private static byte[] jpeg(BufferedImage image) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpg").next();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream out = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(out);
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(QUALITY);
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }

    public static ResponseEntity<Resource> imageResponse(Resource image) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePrivate()).body(image);
    }

    /** Vérifie le format et les dimensions avant de décoder, pour éviter les « bombes » de décompression. */
    private BufferedImage decode(byte[] bytes) throws IOException {
        try (InputStream in = new ByteArrayInputStream(bytes); ImageInputStream stream = ImageIO.createImageInputStream(in)) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) {
                throw BusinessException.badRequest("IMAGE_INVALID");
            }
            ImageReader reader = readers.next();
            try {
                if (!FORMATS.contains(reader.getFormatName().toLowerCase())) {
                    throw BusinessException.badRequest("IMAGE_INVALID");
                }
                reader.setInput(stream);
                if ((long) reader.getWidth(0) * reader.getHeight(0) > MAX_PIXELS) {
                    throw BusinessException.badRequest("IMAGE_TOO_LARGE");
                }
                return reader.read(0);
            } finally {
                reader.dispose();
            }
        }
    }

    private BufferedImage normalize(BufferedImage source) {
        double scale = Math.min(1, (double) MAX_SIDE / Math.max(source.getWidth(), source.getHeight()));
        int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
        BufferedImage target = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = target.createGraphics();
        g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION,
                java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.drawImage(source, 0, 0, width, height, Color.WHITE, null);
        g.dispose();
        return target;
    }

    /**
     * Stockage objet activé : les photos déjà en base y sont déplacées par petits lots, en arrière-plan, puis
     * effacées de PostgreSQL. Une photo est effacée de la base seulement après avoir été écrite dans le stockage.
     */
    @Scheduled(initialDelay = 60_000, fixedDelay = 300_000)
    public void moveToObjectStore() {
        if (!objects.enabled()) {
            return;
        }
        try {
            List<String> names = jdbc.queryForList("SELECT name FROM stored_files ORDER BY created_at LIMIT 25", String.class);
            for (String name : names) {
                List<byte[]> content = jdbc.query("SELECT content FROM stored_files WHERE name = ?", (rs, n) -> rs.getBytes(1), name);
                if (!content.isEmpty()) {
                    objects.put(name, content.get(0));
                    jdbc.update("DELETE FROM stored_files WHERE name = ?", name);
                }
            }
            if (!names.isEmpty()) {
                log.info("{} photo(s) déplacée(s) vers le stockage objet.", names.size());
            }
        } catch (SdkException | DataAccessException e) {
            log.warn("Déplacement des photos interrompu ({}), reprise plus tard.", e.getClass().getSimpleName());
        }
    }
}
