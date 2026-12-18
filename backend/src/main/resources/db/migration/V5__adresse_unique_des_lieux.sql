-- address_key : nom, quartier et ville sans accents ni majuscules. Vide pour un lieu refusé, dont l'adresse se libère.
-- accuracy_m : précision du GPS quand l'auteur a été localisé sur place.
ALTER TABLE landmarks
  ADD COLUMN address_key VARCHAR(400) NULL AFTER neighborhood,
  ADD COLUMN accuracy_m DOUBLE NULL AFTER longitude,
  ADD CONSTRAINT uk_landmarks_address UNIQUE (address_key);

INSERT INTO landmark_categories (code) VALUES ('HOME'), ('SHOP');
