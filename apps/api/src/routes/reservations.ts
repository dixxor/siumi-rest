import { randomBytes } from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { db } from "../db.js";
import { sendAdminWhatsAppNotification } from "../integrations/whatsapp.js";

const router = Router();
const DateString = z.string().date();
const DateRange = z.object({ checkIn: DateString, checkOut: DateString }).refine((value) => value.checkOut > value.checkIn, { message: "Check-out must be after check-in.", path: ["checkOut"] });
const AvailabilityQuery = DateRange.extend({ guests: z.coerce.number().int().min(1).max(20) });
const ReservationBody = DateRange.extend({
  roomId: z.string().uuid(),
  guestName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  email: z.string().trim().email().max(254),
  guests: z.number().int().min(1).max(20),
  specialRequests: z.string().trim().max(1500).optional().default(""),
});
const requestLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

function sriLankaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function validationMessage(error: z.ZodError) { return error.issues.map((issue) => issue.message).join(" "); }

router.get("/rooms/availability", async (request, response) => {
  const parsed = AvailabilityQuery.safeParse(request.query);
  if (!parsed.success) return response.status(400).json({ error: validationMessage(parsed.error) });
  const { checkIn, checkOut, guests } = parsed.data;
  if (checkIn < sriLankaToday()) return response.status(400).json({ error: "Check-in must be today or a future date in Sri Lanka." });
  if (!db) return response.status(503).json({ error: "Availability is not configured yet. Please contact the hotel team." });

  try {
    const result = await db.query(
      `SELECT r.id, r.name, r.description, r.max_occupancy, r.price_per_night::text AS price_per_night, r.currency,
        NOT EXISTS (
          SELECT 1 FROM reservations b
          WHERE b.room_id = r.id AND b.status = 'confirmed'
            AND daterange(b.check_in, b.check_out, '[)') && daterange($1::date, $2::date, '[)')
        ) AS available
       FROM rooms r
       WHERE r.is_active = true AND r.max_occupancy >= $3
       ORDER BY r.sort_order, r.name`,
      [checkIn, checkOut, guests],
    );
    return response.json({ checkIn, checkOut, guests, rooms: result.rows });
  } catch (error) {
    console.error("Room availability lookup failed:", error);
    return response.status(503).json({ error: "Availability could not be checked. Please contact the hotel team." });
  }
});

router.post("/reservations", requestLimit, async (request, response) => {
  const parsed = ReservationBody.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: validationMessage(parsed.error) });
  const reservation = parsed.data;
  if (reservation.checkIn < sriLankaToday()) return response.status(400).json({ error: "Check-in must be today or a future date in Sri Lanka." });
  if (!db) return response.status(503).json({ error: "Online reservations are not configured yet. Please use the WhatsApp enquiry option." });

  let client;
  try {
    client = await db.connect();
    await client.query("BEGIN");
    const roomResult = await client.query(
      "SELECT id, name, max_occupancy, price_per_night::text, currency FROM rooms WHERE id = $1 AND is_active = true FOR UPDATE",
      [reservation.roomId],
    );
    const room = roomResult.rows[0] as { id: string; name: string; max_occupancy: number; price_per_night: string | null; currency: string } | undefined;
    if (!room || room.max_occupancy < reservation.guests) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "That room is unavailable for the selected guest count." });
    }

    const conflict = await client.query(
      `SELECT EXISTS (
        SELECT 1 FROM reservations
        WHERE room_id = $1 AND status = 'confirmed'
          AND daterange(check_in, check_out, '[)') && daterange($2::date, $3::date, '[)')
      ) AS has_conflict`,
      [reservation.roomId, reservation.checkIn, reservation.checkOut],
    );
    if (conflict.rows[0]?.has_conflict) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "This room has just become unavailable for those dates. Please choose another option." });
    }

    const nights = (Date.parse(`${reservation.checkOut}T00:00:00Z`) - Date.parse(`${reservation.checkIn}T00:00:00Z`)) / 86_400_000;
    const total = room.price_per_night === null ? null : (Number(room.price_per_night) * nights).toFixed(2);
    const reference = `SR-${new Date().getUTCFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const inserted = await client.query(
      `INSERT INTO reservations
        (booking_reference, room_id, guest_name, contact_phone, email, guests, check_in, check_out, special_requests, status, total_amount, currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, 'pending', $10, $11)
       RETURNING booking_reference, status, check_in, check_out, guests, total_amount::text AS total_amount, currency`,
      [reference, reservation.roomId, reservation.guestName, reservation.phone, reservation.email, reservation.guests, reservation.checkIn, reservation.checkOut, reservation.specialRequests, total, room.currency],
    );
    await client.query("COMMIT");
    const notification = await sendAdminWhatsAppNotification({
      reference, guestName: reservation.guestName, phone: reservation.phone, email: reservation.email,
      roomName: room.name, guests: reservation.guests, checkIn: reservation.checkIn,
      checkOut: reservation.checkOut, specialRequests: reservation.specialRequests,
    });
    await db.query(
      `INSERT INTO notification_attempts (reservation_id, channel, status, provider_message_id, error_code)
       SELECT id, 'whatsapp', $2, $3, $4 FROM reservations WHERE booking_reference = $1`,
      [reference, notification.status, notification.providerMessageId, notification.errorCode],
    ).catch((error) => console.error("WhatsApp notification attempt could not be recorded:", error));
    return response.status(201).json({ reservation: inserted.rows[0], notification, message: "Request received. The hotel team must confirm availability before the stay is booked." });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);
    const code = (error as { code?: string }).code;
    if (code === "23P01" || code === "23505") return response.status(409).json({ error: "This room is no longer available for those dates." });
    console.error("Reservation request could not be saved:", error);
    return response.status(503).json({ error: "The reservation request could not be saved. Please contact the hotel team." });
  } finally {
    client?.release();
  }
});

router.get("/rooms", async (_request, response) => {
  if (!db) return response.status(503).json({ error: "Room information is not configured." });
  try {
    const result = await db.query("SELECT id,slug,name,description,max_occupancy,price_per_night::text AS price_per_night,currency,amenities,image_urls FROM rooms WHERE is_active=true ORDER BY sort_order,name");
    return response.json({ rooms: result.rows });
  } catch (error) { console.error("Public room list failed:", error); return response.status(503).json({ error: "Room information is unavailable." }); }
});

router.get("/offers", async (_request, response) => {
  if (!db) return response.status(503).json({ error: "Offers are not configured." });
  try {
    const result = await db.query("SELECT id,title,slug,description,terms,starts_on,ends_on,price_per_night::text AS price_per_night,image_url FROM offers WHERE is_active=true AND (starts_on IS NULL OR starts_on<=CURRENT_DATE) AND (ends_on IS NULL OR ends_on>=CURRENT_DATE) ORDER BY sort_order,created_at DESC");
    return response.json({ offers: result.rows });
  } catch (error) { console.error("Public offers failed:", error); return response.status(503).json({ error: "Offers are unavailable." }); }
});

router.get("/gallery", async (_request, response) => {
  if (!db) return response.status(503).json({ error: "Gallery is not configured." });
  try {
    const result = await db.query("SELECT id,image_url,alt_text,caption,category FROM gallery_images WHERE is_published=true ORDER BY sort_order,created_at DESC");
    return response.json({ images: result.rows });
  } catch (error) { console.error("Public gallery failed:", error); return response.status(503).json({ error: "Gallery is unavailable." }); }
});

router.get("/content/public", async (_request, response) => {
  if (!db) return response.status(503).json({ error: "Website content is not configured." });
  try {
    const result = await db.query("SELECT content_key,content_value FROM site_content WHERE content_key LIKE 'public.%' ORDER BY content_key");
    return response.json({ content: result.rows });
  } catch (error) { console.error("Public website content failed:", error); return response.status(503).json({ error: "Website content is unavailable." }); }
});
export { router as reservationRouter };



