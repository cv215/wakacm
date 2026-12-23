-- Preuve de position : la personne partage sa position du moment et une photo prise à l'instant avec l'appareil
-- photo (jamais importée), par un lien que des administrateurs (ex. KIFAA) ouvrent pour certifier qu'elle y était.
-- Seule l'empreinte SHA-256 du jeton du lien est gardée ; la photo est effacée à la révocation ou à l'expiration.
CREATE TABLE location_proofs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  accuracy_m DOUBLE PRECISION NOT NULL,
  mocked BOOLEAN NULL,
  address VARCHAR(300) NULL,
  photo_file VARCHAR(100) NULL,
  views INTEGER NOT NULL DEFAULT 0,
  last_viewed_at TIMESTAMP WITH TIME ZONE NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  revoked_at TIMESTAMP WITH TIME ZONE NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE INDEX idx_location_proofs_user ON location_proofs (user_id, created_at DESC);
CREATE INDEX idx_location_proofs_expiry ON location_proofs (expires_at) WHERE photo_file IS NOT NULL;
