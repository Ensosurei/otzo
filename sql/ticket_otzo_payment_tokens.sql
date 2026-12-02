USE ticket_otzo;

-- Conserva las preferencias existentes y permite guardar identificadores enmascarados.
ALTER TABLE ticket_payment_preferences MODIFY COLUMN card_id VARCHAR(32) NOT NULL;
