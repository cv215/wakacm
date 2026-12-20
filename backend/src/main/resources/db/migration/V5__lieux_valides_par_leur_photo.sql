-- « Photo correcte » sur un lieu encore en attente ne validait que la photo : le lieu restait introuvable.
-- Ces lieux ont été vus et acceptés par un administrateur ; ils sont publiés.
UPDATE landmarks SET status = 'APPROVED' WHERE status = 'PENDING' AND photo_checked;
