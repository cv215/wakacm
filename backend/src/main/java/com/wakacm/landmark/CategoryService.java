package com.wakacm.landmark;

import com.wakacm.administration.AdminLogService;
import com.wakacm.exception.BusinessException;
import com.wakacm.security.AppPrincipal;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Catégories de lieux : l'administration en ajoute pour que chacun puisse classer son adresse facilement. */
@Service
@RequiredArgsConstructor
public class CategoryService {
    private final LandmarkCategoryRepository categories;
    private final AdminLogService adminLog;
    private final JdbcTemplate jdbc;

    /** Catégories proposées aux utilisateurs (celles d'origine et celles ajoutées, encore actives). */
    @Transactional(readOnly = true)
    public List<CategoryDtos.CategoryDto> active() {
        return categories.findAll().stream().filter(LandmarkCategory::isActive).map(c -> dto(c, 0)).toList();
    }

    @Transactional(readOnly = true)
    public List<CategoryDtos.CategoryDto> all() {
        return categories.findAll().stream().map(c -> dto(c, jdbc.queryForObject(
                "SELECT COUNT(*) FROM landmarks WHERE category_id = ?", Long.class, c.getId()))).toList();
    }

    @Transactional
    public CategoryDtos.CategoryDto create(AppPrincipal actor, CategoryDtos.Edit edit) {
        String code = codeOf(edit.labelFr());
        if (code.length() < 2) {
            throw BusinessException.badRequest("CATEGORY_LABEL_INVALID");
        }
        if (categories.findByCode(code).isPresent() || labelTaken(edit.labelFr(), null)) {
            throw BusinessException.conflict("CATEGORY_EXISTS");
        }
        LandmarkCategory c = new LandmarkCategory();
        c.setCode(code);
        c.setCustom(true);
        apply(c, edit);
        categories.save(c);
        adminLog.record(actor, "CATEGORY_CREATED", code, c.getLabelFr() + " / " + c.getLabelEn());
        return dto(c, 0);
    }

    @Transactional
    public CategoryDtos.CategoryDto update(AppPrincipal actor, Long id, CategoryDtos.Edit edit) {
        LandmarkCategory c = categories.findById(id).orElseThrow(() -> BusinessException.notFound("CATEGORY_UNKNOWN"));
        if (!c.isCustom()) {
            // Les catégories d'origine sont traduites dans les applications : on peut seulement les retirer ou les remettre.
            if (edit.active() != null) {
                c.setActive(edit.active());
            }
        } else {
            if (labelTaken(edit.labelFr(), c.getId())) {
                throw BusinessException.conflict("CATEGORY_EXISTS");
            }
            apply(c, edit);
        }
        if ("OTHER".equals(c.getCode()) && !c.isActive()) {
            throw BusinessException.badRequest("CATEGORY_REQUIRED");
        }
        adminLog.record(actor, "CATEGORY_UPDATED", c.getCode(),
                c.getLabelFr() + " / " + c.getLabelEn() + (c.isActive() ? "" : " (retirée)"));
        return dto(c, 0);
    }

    private boolean labelTaken(String label, Long except) {
        String key = codeOf(label);
        return categories.findAll().stream().anyMatch(c -> !c.getId().equals(except)
                && (c.getCode().equals(key) || c.getLabelFr() != null && codeOf(c.getLabelFr()).equals(key)));
    }

    private static void apply(LandmarkCategory c, CategoryDtos.Edit edit) {
        c.setLabelFr(edit.labelFr().trim());
        c.setLabelEn(edit.labelEn().trim());
        c.setIcon(edit.icon());
        if (edit.active() != null) {
            c.setActive(edit.active());
        }
    }

    /** « Salle de fête » → SALLE_DE_FETE. */
    static String codeOf(String label) {
        String plain = Normalizer.normalize(label.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
                .toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        return plain.length() > 40 ? plain.substring(0, 40) : plain;
    }

    private static CategoryDtos.CategoryDto dto(LandmarkCategory c, long places) {
        return new CategoryDtos.CategoryDto(c.getId(), c.getCode(), c.getLabelFr(), c.getLabelEn(), c.getIcon(),
                c.isCustom(), c.isActive(), places);
    }
}
