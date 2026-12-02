-- Ticket OTZO — esquema transaccional para TiDB Cloud
-- Ejecuta este archivo desde el SQL Editor de TiDB Cloud.
-- El catálogo, recintos, mapas e información descriptiva viven en MongoDB.
-- Los IDs event_id y venue_id enlazan documentos MongoDB con estos registros.

CREATE DATABASE IF NOT EXISTS ticket_otzo
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE ticket_otzo;

-- Inventario de asientos. Cada asiento se mantiene como una fila para que
-- una reserva pueda bloquear y cambiar su estado de forma transaccional.
CREATE TABLE IF NOT EXISTS ticket_seats (
  seat_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id VARCHAR(80) NOT NULL COMMENT 'ID compartido con MongoDB events._id',
  venue_id VARCHAR(80) NULL COMMENT 'ID compartido con MongoDB venues._id',
  section_id VARCHAR(80) NULL COMMENT 'ID de sección del mapa en MongoDB seat_maps',
  zone_name VARCHAR(100) NOT NULL,
  row_label VARCHAR(32) NOT NULL DEFAULT '',
  seat_number VARCHAR(32) NOT NULL,
  price_amount DECIMAL(10,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'MXN',
  status ENUM('AVAILABLE', 'HELD', 'SOLD') NOT NULL DEFAULT 'AVAILABLE',
  held_by_user_id VARCHAR(80) NULL COMMENT 'ID del usuario en el servicio de cuentas',
  hold_order_id BIGINT UNSIGNED NULL,
  held_at TIMESTAMP(3) NULL,
  hold_expires_at TIMESTAMP(3) NULL COMMENT 'Reserva inicial: 5 minutos',
  payment_grace_until TIMESTAMP(3) NULL COMMENT 'Plazo final de pago: dos minutos después de la selección',
  sold_at TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (seat_id),
  UNIQUE KEY uq_ticket_seat (event_id, zone_name, row_label, seat_number),
  KEY idx_seats_event_status (event_id, status, zone_name),
  KEY idx_seats_hold_expiry (status, hold_expires_at),
  KEY idx_seats_order (hold_order_id)
) ENGINE=InnoDB;

-- Órdenes y montos confirmados. No almacenar datos de tarjeta en esta tabla.
CREATE TABLE IF NOT EXISTS ticket_orders (
  order_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_code VARCHAR(40) NOT NULL,
  user_id VARCHAR(80) NOT NULL,
  status ENUM('RESERVED', 'PAYMENT_RETRY', 'PAID', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'RESERVED',
  currency CHAR(3) NOT NULL DEFAULT 'MXN',
  subtotal DECIMAL(12,2) NOT NULL,
  service_fee DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(12,2) NOT NULL,
  idempotency_key VARCHAR(120) NOT NULL,
  reserved_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  hold_expires_at TIMESTAMP(3) NOT NULL,
  payment_grace_until TIMESTAMP(3) NULL,
  paid_at TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (order_id),
  UNIQUE KEY uq_ticket_order_code (order_code),
  UNIQUE KEY uq_ticket_order_idempotency (idempotency_key),
  KEY idx_ticket_orders_user_created (user_id, created_at),
  KEY idx_ticket_orders_expiration (status, hold_expires_at),
  KEY idx_ticket_orders_payment_grace (status, payment_grace_until)
) ENGINE=InnoDB;

-- Una línea por asiento. ticket_id enlaza con el boleto en MongoDB tickets._id.
CREATE TABLE IF NOT EXISTS ticket_order_items (
  order_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  seat_id BIGINT UNSIGNED NOT NULL,
  event_id VARCHAR(80) NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  service_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  ticket_id VARCHAR(80) NULL COMMENT 'ID del boleto emitido en MongoDB',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (order_item_id),
  UNIQUE KEY uq_order_seat (order_id, seat_id),
  UNIQUE KEY uq_ticket_id (ticket_id),
  KEY idx_ticket_items_seat (seat_id),
  KEY idx_ticket_items_event (event_id)
) ENGINE=InnoDB;

-- Historial de intentos de pago; guardar solo referencias y estados del proveedor.
CREATE TABLE IF NOT EXISTS ticket_payment_attempts (
  payment_attempt_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  provider VARCHAR(60) NOT NULL,
  provider_payment_id VARCHAR(120) NULL,
  status ENUM('PENDING', 'APPROVED', 'DECLINED', 'ERROR', 'CANCELLED') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'MXN',
  failure_code VARCHAR(80) NULL,
  attempted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (payment_attempt_id),
  UNIQUE KEY uq_provider_payment (provider, provider_payment_id),
  KEY idx_payment_attempts_order (order_id, attempted_at)
) ENGINE=InnoDB;

-- Importante para la lógica de compra (se implementa en el servicio):
-- 1) Abrir transacción y seleccionar los asientos solicitados con FOR UPDATE,
--    siempre en orden ascendente por seat_id para reducir interbloqueos.
-- 2) Verificar que estén AVAILABLE o que una reserva anterior ya expiró.
-- 3) Cambiar a HELD con el plazo de selección iniciado al abrir la pantalla.
-- 4) Conservar el apartado hasta dos minutos después de ese plazo durante el pago.
-- 5) Solo después del pago aprobado cambiar a SOLD y confirmar la orden.
-- 6) Emitir el documento de MongoDB tickets de forma idempotente después del pago.
