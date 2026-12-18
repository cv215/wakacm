-- Les lieux déjà enregistrés n'ont ni quartier ni photo : les deux colonnes restent facultatives en base.
ALTER TABLE landmarks
  ADD COLUMN neighborhood VARCHAR(100) NULL AFTER city,
  ADD COLUMN photo_file VARCHAR(60) NULL AFTER status;
