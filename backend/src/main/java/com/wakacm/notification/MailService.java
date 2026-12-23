package com.wakacm.notification;

import com.wakacm.configuration.WakacmProperties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/** Envoi asynchrone : la durée de réponse ne révèle pas si un compte existe. */
@Slf4j
@Service
public class MailService {
    private final ObjectProvider<JavaMailSender> sender;
    private final WakacmProperties properties;
    private final boolean configured;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    public MailService(ObjectProvider<JavaMailSender> sender, WakacmProperties properties,
                       @Value("${spring.mail.host:}") String host) {
        this.sender = sender;
        this.properties = properties;
        this.configured = !host.isBlank();
    }

    public boolean isConfigured() {
        return configured;
    }

    public void sendPasswordResetCode(String to, String firstName, String language, String code) {
        if (!configured) {
            log.warn("Réinitialisation demandée mais aucun serveur SMTP n'est configuré (WAKACM_SMTP_HOST).");
            return;
        }
        boolean english = "en".equals(language);
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(properties.mailFrom());
        message.setTo(to);
        message.setSubject(english ? "Your MyWakaCM code: " + code : "Votre code MyWakaCM : " + code);
        message.setText(english
                ? "Hello " + firstName + ",\n\nYour code to choose a new password is:\n\n    " + code
                + "\n\nEnter it in the MyWakaCM app. It is valid for 15 minutes. Never share it: the MyWakaCM team will"
                + " never ask you for it.\n\nIf you did not ask for this, ignore this message: your password stays the same."
                : "Bonjour " + firstName + ",\n\nVotre code pour choisir un nouveau mot de passe est :\n\n    " + code
                + "\n\nSaisissez-le dans l'application MyWakaCM. Il est valable 15 minutes. Ne le communiquez à personne :"
                + " l'équipe MyWakaCM ne vous le demandera jamais.\n\nSi vous n'êtes pas à l'origine de cette demande,"
                + " ignorez ce message : votre mot de passe reste inchangé.");
        executor.execute(() -> {
            try {
                sender.getObject().send(message);
            } catch (MailException e) {
                log.error("Échec d'envoi d'un e-mail de réinitialisation : {}", e.getClass().getSimpleName());
            }
        });
    }

    /** Message à un utilisateur (adresse à corriger…) ; sans serveur SMTP, la notification dans l'application suffit. */
    public void sendNotice(String to, String subject, String text) {
        if (!configured || to == null || to.isBlank()) {
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(properties.mailFrom());
        message.setTo(to);
        message.setSubject(subject);
        message.setText(text);
        executor.execute(() -> {
            try {
                sender.getObject().send(message);
            } catch (MailException e) {
                log.error("Échec d'envoi d'un e-mail à un utilisateur : {}", e.getClass().getSimpleName());
            }
        });
    }

    /** Alerte technique (panne) aux superadmins ; sans serveur SMTP, l'alerte reste visible dans l'espace superadmin. */
    public void sendAlert(java.util.List<String> to, String subject, String text) {
        if (!configured) {
            log.warn("Panne non envoyée par e-mail : aucun serveur SMTP configuré (WAKACM_SMTP_HOST).");
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(properties.mailFrom());
        message.setTo(to.toArray(String[]::new));
        message.setSubject(subject);
        message.setText(text);
        executor.execute(() -> {
            try {
                sender.getObject().send(message);
            } catch (MailException e) {
                log.error("Échec d'envoi d'une alerte de panne : {}", e.getClass().getSimpleName());
            }
        });
    }

    @PreDestroy
    void shutdown() {
        executor.shutdown();
    }
}
