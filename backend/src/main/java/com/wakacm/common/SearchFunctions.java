package com.wakacm.common;

import org.hibernate.boot.model.FunctionContributions;
import org.hibernate.boot.model.FunctionContributor;
import org.hibernate.type.StandardBasicTypes;

/**
 * Fonction SQL {@code wk_plain(texte)} (minuscules, sans accents), créée par la migration V1 : utilisable dans les
 * requêtes JPQL et les critères, où elle profite des index trigrammes.
 */
public class SearchFunctions implements FunctionContributor {
    @Override
    public void contributeFunctions(FunctionContributions contributions) {
        contributions.getFunctionRegistry().registerPattern("wk_plain", "wk_plain(?1)",
                contributions.getTypeConfiguration().getBasicTypeRegistry().resolve(StandardBasicTypes.STRING));
    }
}
