// Upcoming event dates and times are stored in IST. Compare in UTC so registration closes at the published start.
export const publicTicket = `u.ticket_visible = 1
  AND u.ticket_price_paise IS NOT NULL
  AND u.registration_url IS NOT NULL
  AND datetime(u.event_date || ' ' || u.start_time, '-330 minutes') > CURRENT_TIMESTAMP
  AND EXISTS (SELECT 1 FROM homepage_ticket_settings WHERE id = 1 AND visible = 1)`;
