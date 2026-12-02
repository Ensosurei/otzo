USE ticket_otzo;

ALTER TABLE ticket_backups
  MODIFY source ENUM('inventory', 'catalog', 'complete') NOT NULL;
