package com.wakacm.exception;

/**
 * Ce qu'il faut annoncer quand un essai échoue.
 *
 * @param retryAfterS  attente imposée, ou 0
 * @param attemptsLeft essais possibles avant la prochaine attente
 * @param nextPauseS   durée de cette prochaine attente
 */
public record Attempt(long retryAfterS, int attemptsLeft, long nextPauseS) {}
