package com.wakacm.landmark;

import com.wakacm.configuration.WakacmProperties;
import com.wakacm.notification.MailService;
import com.wakacm.user.UserRepository;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** E-mail « votre adresse est à corriger », dans la langue de l'auteur, avec le lien vers ses contributions. */
@Component
@RequiredArgsConstructor
class FixRequestMail {
    private static final Map<String, String> FR = Map.of(
            "PHOTO", "la photo", "POSITION", "la position sur la carte", "NAME", "le nom",
            "CATEGORY", "le type de lieu", "HOURS", "les horaires", "DESCRIPTION", "la description",
            "OTHER", "autre point (voir le message)");
    private static final Map<String, String> EN = Map.of(
            "PHOTO", "the photo", "POSITION", "the position on the map", "NAME", "the name",
            "CATEGORY", "the type of place", "HOURS", "the opening hours", "DESCRIPTION", "the description",
            "OTHER", "something else (see the message)");

    private final UserRepository users;
    private final MailService mail;
    private final WakacmProperties properties;

    void send(Landmark landmark, List<String> issues, String comment) {
        if (!mail.isConfigured()) {
            return;
        }
        users.findById(landmark.getCreatedBy()).ifPresent(user -> {
            boolean en = "en".equals(user.getLanguage());
            Map<String, String> labels = en ? EN : FR;
            String list = issues.stream().distinct().map(i -> "- " + labels.getOrDefault(i, i))
                    .collect(Collectors.joining("\n"));
            String link = properties.frontendUrl() + "/contributions";
            String text = en
                    ? "Hello " + user.getFirstName() + ",\n\nYour address \"" + landmark.address()
                      + "\" needs a correction before it can be published:\n" + list
                      + (comment == null ? "" : "\n\nMessage from the reviewer: " + comment)
                      + "\n\nCorrect it in My contributions: " + link + "\n\nThe MyWakaCM team"
                    : "Bonjour " + user.getFirstName() + ",\n\nVotre adresse « " + landmark.address()
                      + " » doit être corrigée avant d'être publiée :\n" + list
                      + (comment == null ? "" : "\n\nMessage de l'équipe : " + comment)
                      + "\n\nCorrigez-la dans Mes contributions : " + link + "\n\nL'équipe MyWakaCM";
            mail.sendNotice(user.getEmail(), en ? "MyWakaCM: your address needs a correction"
                    : "MyWakaCM : votre adresse est à corriger", text);
        });
    }
}
