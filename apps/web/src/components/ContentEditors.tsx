import type { FormEvent } from "react";

type Room = { slug: string; name: string; description: string; max_occupancy: number; price_per_night: string | null; currency: string; is_active: boolean; amenities: string[]; image_urls: string[] };
type GalleryImage = { image_url: string; alt_text: string; caption: string; category: string; is_published: boolean };
type EditorProps = { onSave: (value: unknown) => Promise<boolean>; onCancel: () => void; loading: boolean };
const split = (value: FormDataEntryValue | null) => String(value ?? "").split(",").map((part) => part.trim()).filter(Boolean);

export function RoomEditor({ room, onSave, onCancel, loading }: EditorProps & { room: Room }) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const saved = await onSave({
      name: fields.get("name"), slug: fields.get("slug"), description: fields.get("description"),
      maxOccupancy: Number(fields.get("occupancy")), pricePerNight: fields.get("price") ? Number(fields.get("price")) : null,
      currency: fields.get("currency"), amenities: split(fields.get("amenities")), imageUrls: split(fields.get("images")),
      isActive: fields.get("active") === "on",
    });
    if (saved) onCancel();
  }
  return <form className="admin-form-grid" onSubmit={submit}>
    <label>Room name<input name="name" defaultValue={room.name} required minLength={2} /></label>
    <label>Slug<input name="slug" defaultValue={room.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" required /></label>
    <label>Max guests<input name="occupancy" type="number" min="1" max="30" defaultValue={room.max_occupancy} required /></label>
    <label>Price per night<input name="price" type="number" min="0" step="0.01" defaultValue={room.price_per_night ?? ""} /></label>
    <label>Currency<input name="currency" defaultValue={room.currency.trim()} minLength={3} maxLength={3} required /></label>
    <label>Visible on website<input name="active" type="checkbox" defaultChecked={room.is_active} /></label>
    <label className="span-two">Description<textarea name="description" defaultValue={room.description} /></label>
    <label className="span-two">Amenities, comma separated<input name="amenities" defaultValue={room.amenities?.join(", ")} /></label>
    <label className="span-two">Photo paths or HTTPS URLs, comma separated<input name="images" defaultValue={room.image_urls?.join(", ")} /></label>
    <button className="admin-primary" disabled={loading}>Save room</button>
    <button className="admin-outline" type="button" onClick={onCancel}>Cancel</button>
  </form>;
}

export function GalleryEditor({ image, onSave, onCancel, loading }: EditorProps & { image: GalleryImage }) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const saved = await onSave({ imageUrl: fields.get("url"), altText: fields.get("alt"), caption: fields.get("caption"),
      category: fields.get("category"), isPublished: fields.get("published") === "on" });
    if (saved) onCancel();
  }
  return <form className="admin-form-grid" onSubmit={submit}>
    <label className="span-two">Photo path or HTTPS URL<input name="url" defaultValue={image.image_url} required /></label>
    <label>Alternative text<input name="alt" defaultValue={image.alt_text} required minLength={3} /></label>
    <label>Category<select name="category" defaultValue={image.category}>{["property", "rooms", "dining", "destination"].map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
    <label className="span-two">Caption<input name="caption" defaultValue={image.caption} /></label>
    <label>Published<input name="published" type="checkbox" defaultChecked={image.is_published} /></label>
    <button className="admin-primary" disabled={loading}>Save image</button>
    <button className="admin-outline" type="button" onClick={onCancel}>Cancel</button>
  </form>;
}
