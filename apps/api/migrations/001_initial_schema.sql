CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE reservation_status AS ENUM ('pending', 'confirmed', 'cancelled', 'completed');

CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  max_occupancy integer NOT NULL CHECK (max_occupancy > 0),
  price_per_night numeric(12, 2) CHECK (price_per_night IS NULL OR price_per_night >= 0),
  currency char(3) NOT NULL DEFAULT 'LKR',
  amenities text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_reference text NOT NULL UNIQUE,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
  guest_name text NOT NULL,
  contact_phone text NOT NULL,
  email text NOT NULL,
  guests integer NOT NULL CHECK (guests > 0),
  check_in date NOT NULL,
  check_out date NOT NULL,
  special_requests text NOT NULL DEFAULT '',
  status reservation_status NOT NULL DEFAULT 'pending',
  total_amount numeric(12, 2),
  currency char(3) NOT NULL DEFAULT 'LKR',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (check_out > check_in)
);

CREATE INDEX reservations_room_dates_idx ON reservations USING gist (room_id, daterange(check_in, check_out, '[)'));
CREATE INDEX reservations_status_created_idx ON reservations (status, created_at DESC);

ALTER TABLE reservations ADD CONSTRAINT reservations_no_confirmed_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(check_in, check_out, '[)') WITH &&)
  WHERE (status = 'confirmed');
