import { Router, raw } from "express";
import { savePhoto, PhotoStorageError } from "../photo-storage.js";
import { z } from "zod";
import { allowRoles, requireAdmin, type AdminIdentity } from "../admin-auth.js";
import { db } from "../db.js";

const router = Router();
router.use(requireAdmin);
router.post("/photos", raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" }), async (request, response) => {
  if (!Buffer.isBuffer(request.body) || !request.body.length) return response.status(400).json({ error: "Choose a JPEG, PNG or WebP image up to 5 MB." });
  try {
    const imageUrl = await savePhoto(request.body, request.get("content-type")?.split(";")[0] ?? "");
    return response.status(201).json({ imageUrl });
  } catch (error) {
    return response.status(503).json({ error: error instanceof PhotoStorageError ? error.message : "Photo storage is unavailable. Please check the storage setup." });
  }
});
const idSchema = z.string().uuid();
const statusSchema = z.enum(["pending", "confirmed", "cancelled", "completed"]);
const imageLocation = z.string().trim().min(1).max(1000).refine((value) => /^https:\/\//i.test(value) || /^\/photos\/[a-z0-9._-]+\.(?:webp|png|jpe?g)$/i.test(value) || /^\/api\/photos\/[0-9a-f-]{36}\.(?:webp|png|jpg)$/.test(value), "Choose an uploaded photo, an HTTPS image URL or a local /photos/ image path.");
const RoomInput = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  name: z.string().trim().min(2).max(120), description: z.string().max(3000).default(""),
  maxOccupancy: z.number().int().min(1).max(30), pricePerNight: z.number().nonnegative().nullable(),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()).default("LKR"),
  amenities: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  imageUrls: z.array(imageLocation).max(20).default([]), isActive: z.boolean().default(true), sortOrder: z.number().int().min(0).max(10000).default(0),
});
const OfferInput = z.object({
  title: z.string().trim().min(2).max(140), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  description: z.string().max(3000).default(""), terms: z.string().max(3000).default(""),
  startsOn: z.string().date().nullable().default(null), endsOn: z.string().date().nullable().default(null),
  pricePerNight: z.number().nonnegative().nullable().default(null), imageUrl: z.string().url().max(1000).or(z.literal("")).default(""),
  isActive: z.boolean().default(true), sortOrder: z.number().int().min(0).max(10000).default(0),
});
const GalleryInput = z.object({ imageUrl: imageLocation, altText: z.string().trim().min(3).max(240), caption: z.string().max(500).default(""), category: z.enum(["property", "rooms", "dining", "destination"]), isPublished: z.boolean().default(false), sortOrder: z.number().int().min(0).max(10000).default(0) });

function adminId(response: Parameters<import("express").RequestHandler>[1]) { return (response.locals.admin as AdminIdentity).id; }
function validId(raw: unknown) { return idSchema.safeParse(typeof raw === "string" ? raw : ""); }
function validation(error: z.ZodError) { return error.issues.map((issue) => issue.message).join(" "); }
function isConflict(error: unknown) { const code = (error as { code?: string }).code; return code === "23P01" || code === "23505"; }
function asDate(value: unknown) { if (value instanceof Date) return value.toISOString().slice(0, 10); if (typeof value === "string" && value.length >= 10) return value.slice(0, 10); return null; }
function unavailable(response: Parameters<import("express").RequestHandler>[1]) { if (!db) { response.status(503).json({ error: "Admin database is not configured." }); return true; } return false; }

router.get("/dashboard", allowRoles("owner", "manager"), async (_request, response) => {
  if (unavailable(response)) return;
  try {
    const reservations = await db!.query("SELECT status, count(*)::int AS count FROM reservations GROUP BY status");
    const rooms = await db!.query("SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active)::int AS active FROM rooms");
    const recent = await db!.query("SELECT b.booking_reference, b.guest_name, b.check_in, b.check_out, b.status, r.name AS room_name FROM reservations b JOIN rooms r ON r.id = b.room_id ORDER BY b.created_at DESC LIMIT 8");
    const counts = Object.fromEntries(reservations.rows.map((row) => [row.status, row.count]));
    response.json({ reservations: { total: Object.values(counts).reduce((sum: number, value) => sum + Number(value), 0), pending: counts.pending ?? 0, confirmed: counts.confirmed ?? 0, cancelled: counts.cancelled ?? 0, completed: counts.completed ?? 0 }, rooms: rooms.rows[0], recent: recent.rows });
  } catch (error) { console.error("Dashboard summary failed:", error); response.status(503).json({ error: "Dashboard summary is unavailable." }); }
});

router.get("/reservations", allowRoles("owner", "manager"), async (request, response) => {
  if (unavailable(response)) return;
  const parsedStatus = request.query.status ? statusSchema.safeParse(request.query.status) : null;
  if (parsedStatus && !parsedStatus.success) return response.status(400).json({ error: "Unknown reservation status." });
  const q = typeof request.query.q === "string" ? request.query.q.trim().slice(0, 100) : "";
  const fromValue = request.query.from ? z.string().date().safeParse(request.query.from) : null;
  const toValue = request.query.to ? z.string().date().safeParse(request.query.to) : null;
  if (fromValue && !fromValue.success || toValue && !toValue.success) return response.status(400).json({ error: "Use valid dates for the check-in date range." });
  const from = fromValue?.success ? fromValue.data : null;
  const to = toValue?.success ? toValue.data : null;
  if (from && to && from > to) return response.status(400).json({ error: "The start date must not come after the end date." });
  try {
    const result = await db!.query(
      `SELECT b.*, r.name AS room_name FROM reservations b JOIN rooms r ON r.id = b.room_id
       WHERE ($1::reservation_status IS NULL OR b.status = $1::reservation_status)
         AND ($2::date IS NULL OR b.check_in >= $2::date) AND ($3::date IS NULL OR b.check_in <= $3::date)
         AND ($4::text = '' OR b.guest_name ILIKE '%' || $4 || '%' OR b.booking_reference ILIKE '%' || $4 || '%' OR b.email ILIKE '%' || $4 || '%')
       ORDER BY b.created_at DESC LIMIT 250`,
      [parsedStatus?.success ? parsedStatus.data : null, from, to, q],
    );
    response.json({ reservations: result.rows });
  } catch (error) { console.error("Reservation list failed:", error); response.status(503).json({ error: "Reservations could not be loaded." }); }
});

router.patch("/reservations/:id/status", allowRoles("owner", "manager"), async (request, response) => {
  if (unavailable(response)) return;
  const id = validId(request.params.id);
  const status = statusSchema.safeParse(request.body?.status);
  if (!id.success || !status.success) return response.status(400).json({ error: "Provide a valid reservation ID and status." });
  try {
    const result = await db!.query(
      "UPDATE reservations SET status = $1, status_updated_by = $2, updated_at = now() WHERE id = $3 RETURNING booking_reference, status, check_in, check_out",
      [status.data, adminId(response), id.data],
    );
    if (!result.rowCount) return response.status(404).json({ error: "Reservation not found." });
    return response.json({ reservation: result.rows[0] });
  } catch (error) {
    if (isConflict(error)) return response.status(409).json({ error: "That room has another confirmed reservation for the selected dates." });
    console.error("Reservation status update failed:", error); return response.status(503).json({ error: "Reservation status could not be updated." });
  }
});

router.get("/rooms", async (_request, response) => {
  if (unavailable(response)) return;
  try { const result = await db!.query("SELECT * FROM rooms ORDER BY sort_order, name"); response.json({ rooms: result.rows }); }
  catch (error) { console.error("Room list failed:", error); response.status(503).json({ error: "Rooms could not be loaded." }); }
});
router.post("/rooms", allowRoles("owner", "manager"), async (request, response) => {
  if (unavailable(response)) return;
  const parsed = RoomInput.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: validation(parsed.error) });
  const room = parsed.data;
  try {
    const result = await db!.query(
      `INSERT INTO rooms (slug, name, description, max_occupancy, price_per_night, currency, amenities, image_urls, is_active, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [room.slug, room.name, room.description, room.maxOccupancy, room.pricePerNight, room.currency, room.amenities, room.imageUrls, room.isActive, room.sortOrder],
    );
    response.status(201).json({ room: result.rows[0] });
  } catch (error) { if (isConflict(error)) return response.status(409).json({ error: "A room with this slug already exists." }); console.error("Room creation failed:", error); response.status(503).json({ error: "Room could not be created." }); }
});
router.put("/rooms/:id", allowRoles("owner", "manager"), async (request, response) => {
  if (unavailable(response)) return;
  const id = validId(request.params.id); const parsed = RoomInput.partial().safeParse(request.body);
  if (!id.success || !parsed.success || !Object.keys(parsed.data).length) return response.status(400).json({ error: "Provide a valid room ID and at least one room field." });
  try {
    const current = await db!.query("SELECT * FROM rooms WHERE id = $1", [id.data]);
    if (!current.rowCount) return response.status(404).json({ error: "Room not found." });
    const row = current.rows[0];
    const merged = RoomInput.parse({ slug: row.slug, name: row.name, description: row.description, maxOccupancy: row.max_occupancy, pricePerNight: row.price_per_night === null ? null : Number(row.price_per_night), currency: row.currency.trim(), amenities: row.amenities, imageUrls: row.image_urls, isActive: row.is_active, sortOrder: row.sort_order, ...parsed.data });
    const result = await db!.query(
      `UPDATE rooms SET slug=$1,name=$2,description=$3,max_occupancy=$4,price_per_night=$5,currency=$6,amenities=$7,image_urls=$8,is_active=$9,sort_order=$10,updated_at=now() WHERE id=$11 RETURNING *`,
      [merged.slug, merged.name, merged.description, merged.maxOccupancy, merged.pricePerNight, merged.currency, merged.amenities, merged.imageUrls, merged.isActive, merged.sortOrder, id.data],
    );
    return response.json({ room: result.rows[0] });
  } catch (error) { if (isConflict(error)) return response.status(409).json({ error: "A room with this slug already exists." }); if (error instanceof z.ZodError) return response.status(400).json({ error: validation(error) }); console.error("Room update failed:", error); return response.status(503).json({ error: "Room could not be updated." }); }
});
router.delete("/rooms/:id", allowRoles("owner", "manager"), async (request, response) => {
  if (unavailable(response)) return;
  const id = validId(request.params.id); if (!id.success) return response.status(400).json({ error: "Invalid room ID." });
  try { const result = await db!.query("UPDATE rooms SET is_active=false,updated_at=now() WHERE id=$1 RETURNING id", [id.data]); if (!result.rowCount) return response.status(404).json({ error: "Room not found." }); return response.status(204).end(); }
  catch (error) { console.error("Room deactivation failed:", error); return response.status(503).json({ error: "Room could not be deactivated." }); }
});

router.get("/offers", async (_request, response) => { if (unavailable(response)) return; try { const result = await db!.query("SELECT * FROM offers ORDER BY sort_order,created_at DESC"); response.json({ offers: result.rows }); } catch (error) { console.error("Offer list failed:", error); response.status(503).json({ error: "Offers could not be loaded." }); } });
router.post("/offers", allowRoles("owner", "manager", "content"), async (request, response) => {
  if (unavailable(response)) return; const parsed = OfferInput.safeParse(request.body); if (!parsed.success) return response.status(400).json({ error: validation(parsed.error) }); const o = parsed.data;
  try { const r = await db!.query("INSERT INTO offers (title,slug,description,terms,starts_on,ends_on,price_per_night,image_url,is_active,sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *", [o.title,o.slug,o.description,o.terms,o.startsOn,o.endsOn,o.pricePerNight,o.imageUrl,o.isActive,o.sortOrder]); return response.status(201).json({ offer: r.rows[0] }); }
  catch (error) { if (isConflict(error)) return response.status(409).json({ error: "An offer with this slug already exists." }); console.error("Offer creation failed:", error); return response.status(503).json({ error: "Offer could not be created." }); }
});
router.put("/offers/:id", allowRoles("owner", "manager", "content"), async (request, response) => {
  if (unavailable(response)) return; const id = validId(request.params.id); const parsed = OfferInput.partial().safeParse(request.body); if (!id.success || !parsed.success || !Object.keys(parsed.data).length) return response.status(400).json({ error: "Provide a valid offer ID and at least one offer field." });
  try { const old = await db!.query("SELECT * FROM offers WHERE id=$1",[id.data]); if(!old.rowCount) return response.status(404).json({error:"Offer not found."}); const row=old.rows[0]; const o=OfferInput.parse({title:row.title,slug:row.slug,description:row.description,terms:row.terms,startsOn:asDate(row.starts_on),endsOn:asDate(row.ends_on),pricePerNight:row.price_per_night===null?null:Number(row.price_per_night),imageUrl:row.image_url,isActive:row.is_active,sortOrder:row.sort_order,...parsed.data}); const r=await db!.query("UPDATE offers SET title=$1,slug=$2,description=$3,terms=$4,starts_on=$5,ends_on=$6,price_per_night=$7,image_url=$8,is_active=$9,sort_order=$10,updated_at=now() WHERE id=$11 RETURNING *",[o.title,o.slug,o.description,o.terms,o.startsOn,o.endsOn,o.pricePerNight,o.imageUrl,o.isActive,o.sortOrder,id.data]); return response.json({offer:r.rows[0]}); }
  catch(error){ if(isConflict(error)) return response.status(409).json({error:"An offer with this slug already exists."}); if(error instanceof z.ZodError) return response.status(400).json({error:validation(error)}); console.error("Offer update failed:",error); return response.status(503).json({error:"Offer could not be updated."}); }
});
router.delete("/offers/:id", allowRoles("owner", "manager", "content"), async (request, response) => { if(unavailable(response)) return; const id=validId(request.params.id); if(!id.success) return response.status(400).json({error:"Invalid offer ID."}); try { const r=await db!.query("UPDATE offers SET is_active=false,updated_at=now() WHERE id=$1 RETURNING id",[id.data]); if(!r.rowCount) return response.status(404).json({error:"Offer not found."}); return response.status(204).end(); } catch(error){ console.error("Offer deactivation failed:",error); return response.status(503).json({error:"Offer could not be deactivated."}); } });

router.get("/gallery", async (_request, response) => { if(unavailable(response)) return; try { const r=await db!.query("SELECT * FROM gallery_images ORDER BY sort_order,created_at DESC"); response.json({images:r.rows}); } catch(error){ console.error("Gallery list failed:",error); response.status(503).json({error:"Gallery could not be loaded."}); } });
router.post("/gallery", allowRoles("owner", "manager", "content"), async (request, response) => { if(unavailable(response)) return; const p=GalleryInput.safeParse(request.body); if(!p.success) return response.status(400).json({error:validation(p.error)}); const i=p.data; try { const r=await db!.query("INSERT INTO gallery_images (image_url,alt_text,caption,category,is_published,sort_order) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",[i.imageUrl,i.altText,i.caption,i.category,i.isPublished,i.sortOrder]); return response.status(201).json({image:r.rows[0]}); } catch(error){ console.error("Gallery image save failed:",error); return response.status(503).json({error:"Gallery image could not be saved."}); } });
router.put("/gallery/:id", allowRoles("owner", "manager", "content"), async (request, response) => { if(unavailable(response)) return; const id=validId(request.params.id); const p=GalleryInput.partial().safeParse(request.body); if(!id.success||!p.success||!Object.keys(p.data).length) return response.status(400).json({error:"Provide a valid image ID and at least one field."}); try { const old=await db!.query("SELECT * FROM gallery_images WHERE id=$1",[id.data]); if(!old.rowCount) return response.status(404).json({error:"Gallery image not found."}); const row=old.rows[0]; const i=GalleryInput.parse({imageUrl:row.image_url,altText:row.alt_text,caption:row.caption,category:row.category,isPublished:row.is_published,sortOrder:row.sort_order,...p.data}); const r=await db!.query("UPDATE gallery_images SET image_url=$1,alt_text=$2,caption=$3,category=$4,is_published=$5,sort_order=$6 WHERE id=$7 RETURNING *",[i.imageUrl,i.altText,i.caption,i.category,i.isPublished,i.sortOrder,id.data]); return response.json({image:r.rows[0]}); } catch(error){ if(error instanceof z.ZodError) return response.status(400).json({error:validation(error)}); console.error("Gallery image update failed:",error); return response.status(503).json({error:"Gallery image could not be updated."}); } });
router.delete("/gallery/:id", allowRoles("owner", "manager", "content"), async (request, response) => { if(unavailable(response)) return; const id=validId(request.params.id); if(!id.success) return response.status(400).json({error:"Invalid image ID."}); try { const r=await db!.query("UPDATE gallery_images SET is_published=false WHERE id=$1 RETURNING id",[id.data]); if(!r.rowCount) return response.status(404).json({error:"Gallery image not found."}); return response.status(204).end(); } catch(error){ console.error("Gallery image unpublish failed:",error); return response.status(503).json({error:"Gallery image could not be unpublished."}); } });

router.get("/content", async (_request,response) => { if(unavailable(response)) return; try { const r=await db!.query("SELECT content_key,content_value,updated_at FROM site_content ORDER BY content_key"); response.json({content:r.rows}); } catch(error){ console.error("Content list failed:",error); response.status(503).json({error:"Website content could not be loaded."}); } });
router.put("/content/:key", allowRoles("owner", "manager", "content"), async (request,response) => { if(unavailable(response)) return; const rawKey=typeof request.params.key === "string" ? request.params.key : ""; const key=z.string().trim().regex(/^[a-z][a-z0-9_.-]{1,79}$/).safeParse(rawKey); const value=z.record(z.string(),z.unknown()).safeParse(request.body?.value); if(!key.success||!value.success) return response.status(400).json({error:"Use a valid content key and a JSON object value."}); try { const r=await db!.query("INSERT INTO site_content (content_key,content_value,updated_by) VALUES ($1,$2::jsonb,$3) ON CONFLICT (content_key) DO UPDATE SET content_value=EXCLUDED.content_value,updated_at=now(),updated_by=EXCLUDED.updated_by RETURNING content_key,content_value,updated_at",[key.data,JSON.stringify(value.data),adminId(response)]); return response.json({content:r.rows[0]}); } catch(error){ console.error("Content update failed:",error); return response.status(503).json({error:"Website content could not be updated."}); } });

export { router as adminRouter };





