-- Une photo envoyée par un utilisateur reste « à vérifier » tant qu'un administrateur ne l'a pas acceptée.
-- Les photos déjà en ligne n'ont jamais été vérifiées une à une : elles passent toutes par la liste une fois.
ALTER TABLE landmarks ADD COLUMN photo_checked BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX ix_landmarks_photo_to_check ON landmarks (id) WHERE photo_file IS NOT NULL AND NOT photo_checked;
