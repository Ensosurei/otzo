USE ticket_otzo;

CREATE TABLE IF NOT EXISTS ticket_selection_windows (
  user_id INT UNSIGNED NOT NULL,
  event_id VARCHAR(80) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id, event_id),
  CONSTRAINT fk_selection_window_user FOREIGN KEY (user_id) REFERENCES ticket_users (id) ON DELETE CASCADE
) ENGINE=InnoDB;
