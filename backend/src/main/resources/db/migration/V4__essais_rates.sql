-- Essais ratés de connexion et d'inscription. Gardés en base pour qu'un redémarrage n'efface pas une attente de 24 h.
-- users.failed_login_attempts et users.locked_until ne sont plus utilisées.
CREATE TABLE access_attempts (
  id CHAR(64) PRIMARY KEY,
  failures INT NOT NULL DEFAULT 0,
  last_at BIGINT NOT NULL DEFAULT 0,
  locked_until BIGINT NOT NULL DEFAULT 0,
  INDEX ix_access_attempts_last (last_at)
);
