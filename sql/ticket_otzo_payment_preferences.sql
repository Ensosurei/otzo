USE ticket_otzo;

CREATE TABLE IF NOT EXISTS ticket_payment_preferences (
  user_id INT UNSIGNED NOT NULL PRIMARY KEY,
  card_id VARCHAR(32) NOT NULL,
  CONSTRAINT fk_ticket_payment_preference_user FOREIGN KEY (user_id) REFERENCES ticket_users (id) ON DELETE CASCADE
) ENGINE=InnoDB;
