import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, Env } from "../env";
import { body, HttpError, newId, notFound, nowIso } from "../lib/http";
import { assertAttachable, mediaUrl, purgeMedia } from "../lib/media";
import { isValidDate, isValidTime, toIstIso } from "../lib/time";
import { id as idSchema, optText, optUrl, text } from "../lib/validate";

/** The hero shows the visible upcoming events as a slider, soonest first. */
export const MAX_EVENTS = 12;
interface Row {
  id: string; title: string; event_slug: string | null; event_date: string;
  start_time: string; venue: string | null; registration_url: string | null;
  cta_text: string; visible: number; created_at: string; updated_at: string;
  ticket_visible: number; ticket_poster_media_id: string | null;
  ticket_price_paise: number | null; ticket_description: string | null; ticket_poster_key: string | null;
}

export const shape = (r: Row) => ({
  id: r.id, title: r.title, eventSlug: r.event_slug, date: r.event_date, time: r.start_time, startsAt: toIstIso(r.event_date, r.start_time),
  venue: r.venue, registrationUrl: r.registration_url, ctaText: r.cta_text, visible: !!r.visible, createdAt: r.created_at, updatedAt: r.updated_at,
  ticketVisible: !!r.ticket_visible, ticketPosterMediaId: r.ticket_poster_media_id,
  ticketPosterUrl: r.ticket_poster_key ? mediaUrl(r.ticket_poster_key) : null,
  ticketPricePaise: r.ticket_price_paise, ticketDescription: r.ticket_description,
});

const selectEvent = `SELECT u.*, m.object_key AS ticket_poster_key
  FROM upcoming_events u LEFT JOIN media m ON m.id = u.ticket_poster_media_id AND m.status = 'ready'`;
export const listEvents = async (env: Env) =>
  (await env.DB.prepare(`${selectEvent} ORDER BY u.event_date, u.start_time, u.created_at`).all<Row>()).results;

const load = async (env: Env, id: string) => {
  const r = await env.DB.prepare(`${selectEvent} WHERE u.id = ?`).bind(id).first<Row>();
  if (!r) throw notFound("Event not found");
  return r;
};

const schema = z.object({
  title: text(120),
  eventSlug: z.string().trim().max(80).regex(/^[a-z0-9-]*$/, "Lowercase letters, digits and dashes only").nullish().transform((v) => v || null),
  date: z.string().refine(isValidDate, "Enter a valid date (YYYY-MM-DD)"),
  time: z.string().refine(isValidTime, "Enter a valid time (HH:MM, 24-hour)"),
  venue: optText(160),
  registrationUrl: optUrl,
  ctaText: z.string().trim().min(1, "Required").max(40, "Max 40 characters").default("Participate now"),
  visible: z.boolean(),
  ticketVisible: z.boolean().optional(),
  ticketPosterMediaId: idSchema.nullish(),
  ticketPricePaise: z.number().int().min(0).max(99_999_999).nullish(),
  ticketDescription: optText(400),
});
const visibilityOnly = z.object({ visible: z.boolean() }).strict();

async function ticketDetails(env: Env, data: z.infer<typeof schema>, existing?: Row) {
  const visible = data.ticketVisible ?? !!existing?.ticket_visible;
  const poster = data.ticketPosterMediaId === undefined ? existing?.ticket_poster_media_id ?? null : data.ticketPosterMediaId;
  const price = data.ticketPricePaise === undefined ? existing?.ticket_price_paise ?? null : data.ticketPricePaise;
  const description = data.ticketDescription === undefined ? existing?.ticket_description ?? null : data.ticketDescription;
  if (visible) {
    const fields: Record<string, string> = {};
    if (!poster) fields.ticketPosterMediaId = "Upload a poster to publish this ticket.";
    if (price === null) fields.ticketPricePaise = "Enter a price, or 0 for a free event.";
    if (!data.registrationUrl) fields.registrationUrl = "Add a registration link to publish this ticket.";
    if (Object.keys(fields).length) throw new HttpError(422, "incomplete_ticket", "Complete the ticket details.", fields);
  }
  if (poster && (visible || poster !== existing?.ticket_poster_media_id)) {
    await assertAttachable(env, poster, "image", "upcoming_events", existing?.id);
  }
  return { visible, poster, price, description };
}

export const event = new Hono<AppEnv>();
event.get("/", async (c) => {
  const setting = await c.env.DB.prepare("SELECT visible FROM homepage_ticket_settings WHERE id = 1").first<{ visible: number }>();
  return c.json({ items: (await listEvents(c.env)).map(shape), ticketSectionVisible: !!setting?.visible });
});

event.patch("/ticket-section", async (c) => {
  const { visible } = await body(c, visibilityOnly);
  await c.env.DB.prepare("UPDATE homepage_ticket_settings SET visible = ? WHERE id = 1").bind(visible ? 1 : 0).run();
  return c.json({ ticketSectionVisible: visible });
});

event.post("/", async (c) => {
  const d = await body(c, schema);
  const n = (await c.env.DB.prepare("SELECT COUNT(*) n FROM upcoming_events").first<{ n: number }>())!.n;
  if (n >= MAX_EVENTS) throw new HttpError(400, "limit_reached", `You can keep up to ${MAX_EVENTS} events. Delete an old one first.`);
  const ticket = await ticketDetails(c.env, d);
  const id = newId();
  await c.env.DB.prepare(
    `INSERT INTO upcoming_events (id, title, event_slug, event_date, start_time, venue, registration_url, cta_text, visible, updated_by,
      ticket_visible, ticket_poster_media_id, ticket_price_paise, ticket_description)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).bind(id, d.title, d.eventSlug, d.date, d.time, d.venue ?? null, d.registrationUrl ?? null, d.ctaText, d.visible ? 1 : 0, c.get("admin").id,
    ticket.visible ? 1 : 0, ticket.poster, ticket.price, ticket.description).run();
  return c.json({ item: shape(await load(c.env, id)) }, 201);
});

event.patch("/:id", async (c) => {
  const existing = await load(c.env, idSchema.parse(c.req.param("id")));
  const raw = await c.req.json().catch(() => null) as Record<string, unknown> | null;
  const toggle = !!raw && typeof raw === "object" && Object.keys(raw).length === 1 && "visible" in raw;
  if (toggle) {
    const { visible } = await body(c, visibilityOnly);
    await c.env.DB.prepare("UPDATE upcoming_events SET visible = ?, updated_at = ?, updated_by = ? WHERE id = ?")
      .bind(visible ? 1 : 0, nowIso(), c.get("admin").id, existing.id).run();
  } else {
    const d = await body(c, schema);
    const ticket = await ticketDetails(c.env, d, existing);
    await c.env.DB.prepare(
      `UPDATE upcoming_events SET title=?, event_slug=?, event_date=?, start_time=?, venue=?, registration_url=?, cta_text=?, visible=?,
        ticket_visible=?, ticket_poster_media_id=?, ticket_price_paise=?, ticket_description=?, updated_at=?, updated_by=? WHERE id=?`,
    ).bind(d.title, d.eventSlug, d.date, d.time, d.venue ?? null, d.registrationUrl ?? null, d.ctaText, d.visible ? 1 : 0,
      ticket.visible ? 1 : 0, ticket.poster, ticket.price, ticket.description, nowIso(), c.get("admin").id, existing.id).run();
    if (existing.ticket_poster_media_id !== ticket.poster) await purgeMedia(c.env, [existing.ticket_poster_media_id]);
  }
  return c.json({ item: shape(await load(c.env, existing.id)) });
});

event.delete("/:id", async (c) => {
  const existing = await load(c.env, idSchema.parse(c.req.param("id")));
  await c.env.DB.prepare("DELETE FROM upcoming_events WHERE id = ?").bind(existing.id).run();
  await purgeMedia(c.env, [existing.ticket_poster_media_id]);
  return c.json({ ok: true });
});
