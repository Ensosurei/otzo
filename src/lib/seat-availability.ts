import 'server-only';

export const seatAvailable = "(status = 'AVAILABLE' OR (status = 'HELD' AND COALESCE(payment_grace_until, hold_expires_at) <= UTC_TIMESTAMP(3)))";
