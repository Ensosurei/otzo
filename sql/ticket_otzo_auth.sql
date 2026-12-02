USE ticket_otzo;

CREATE TABLE IF NOT EXISTS ticket_users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(150) NOT NULL,
  correo VARCHAR(254) NOT NULL,
  username VARCHAR(64) NOT NULL,
  password_hash CHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  rol ENUM('Administrador', 'Cliente', 'Auditor', 'Capturista') NOT NULL DEFAULT 'Cliente',
  estado ENUM('Activo', 'Inactivo') NOT NULL DEFAULT 'Activo',
  closed_at DATETIME(3) DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ticket_user_email (correo),
  UNIQUE KEY uq_ticket_user_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_sessions (
  token_hash BINARY(32) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (token_hash),
  KEY idx_ticket_session_user_expiry (user_id, expires_at),
  CONSTRAINT fk_ticket_session_user FOREIGN KEY (user_id) REFERENCES ticket_users (id) ON DELETE CASCADE
) ENGINE=InnoDB;
