CREATE TABLE notification_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp')),
  status text NOT NULL CHECK (status IN ('accepted', 'failed', 'not_configured')),
  provider_message_id text,
  error_code text,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_attempts_reservation_time_idx ON notification_attempts(reservation_id, attempted_at DESC);
