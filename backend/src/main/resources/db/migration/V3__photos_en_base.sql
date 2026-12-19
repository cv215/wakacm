-- Photos des lieux, signalements, établissements et sites touristiques, gardées en base : le disque d'un hébergeur
-- gratuit (Render) est effacé à chaque redémarrage. name : nom référencé par landmarks.photo_file, report_photos, etc.
CREATE TABLE stored_files (
  name VARCHAR(60) PRIMARY KEY,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL
);
