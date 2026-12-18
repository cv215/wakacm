package com.wakacm.common;

import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Iterator;
import java.util.Set;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Stockage des photos. Chaque image est décodée puis réencodée en JPEG : un fichier piégé est rejeté et les
 * métadonnées (dont la position GPS de l'appareil) disparaissent. Le nom d'origine n'est jamais utilisé.
 */
@Component
public class FileStorage {
    private static final int MAX_SIDE = 1600;
    private static final long MAX_PIXELS = 40_000_000;
    private static final Set<String> FORMATS = Set.of("jpeg", "png");

    private final Path directory;

    public FileStorage(WakacmProperties properties) {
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
            if (!ImageIO.write(normalize(image), "jpg", directory.resolve(name).toFile())) {
                throw BusinessException.badRequest("IMAGE_INVALID");
            }
            return name;
        } catch (IOException e) {
            throw BusinessException.badRequest("IMAGE_INVALID");
        }
    }

    public Resource load(String name) {
        Path path = directory.resolve(name).normalize();
        if (!path.startsWith(directory) || !Files.isRegularFile(path)) {
            throw BusinessException.notFound("PHOTO_NOT_FOUND");
        }
        return new FileSystemResource(path);
    }

    public void delete(String name) {
        try {
            Files.deleteIfExists(directory.resolve(name).normalize());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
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
}
