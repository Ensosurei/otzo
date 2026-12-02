USE ticket_otzo;

CREATE TABLE IF NOT EXISTS ticket_backups (
  id CHAR(36) CHARACTER SET ascii NOT NULL,
  source ENUM('inventory', 'catalog', 'complete') NOT NULL,
  file_name VARCHAR(128) NOT NULL,
  content MEDIUMBLOB NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ticket_backups_created (created_at)
) ENGINE=InnoDB;
