-- Existing upcoming events keep their current slider settings and start with no published ticket.
ALTER TABLE upcoming_events ADD COLUMN ticket_visible INTEGER NOT NULL DEFAULT 0 CHECK (ticket_visible IN (0,1));
ALTER TABLE upcoming_events ADD COLUMN ticket_poster_media_id TEXT REFERENCES media(id) ON DELETE SET NULL;
ALTER TABLE upcoming_events ADD COLUMN ticket_price_paise INTEGER CHECK (ticket_price_paise BETWEEN 0 AND 99999999);
ALTER TABLE upcoming_events ADD COLUMN ticket_description TEXT;
CREATE UNIQUE INDEX idx_upcoming_ticket_poster ON upcoming_events(ticket_poster_media_id);

CREATE TABLE homepage_ticket_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  visible INTEGER NOT NULL CHECK (visible IN (0,1))
);
INSERT INTO homepage_ticket_settings (id, visible) VALUES (1, 1);
