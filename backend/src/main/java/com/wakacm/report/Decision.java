package com.wakacm.report;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Décision d'un validateur sur une contribution ou un signalement. */
public record Decision(@NotNull Boolean approved, @Size(max = 500) String comment) {}
