import { ArrowRight, CalendarDays, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";

type BookingContext = { title?: string; message?: string; roomName?: string; submitLabel?: string };
type BookingModalProps = { open: boolean; onClose: () => void; context?: BookingContext; defaults?: { title?: string; message?: string; submitLabel?: string } };
type AvailableRoom = { id: string; name: string; price_per_night: string | null; currency: string; available: boolean };
const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? window.location.origin : "http://localhost:4000");
const countryCodes = [["LK", "+94", "Sri Lanka"], ["US", "+1", "United States / Canada"], ["GB", "+44", "United Kingdom"], ["IN", "+91", "India"], ["AU", "+61", "Australia"], ["AE", "+971", "United Arab Emirates"], ["DE", "+49", "Germany"], ["FR", "+33", "France"], ["IT", "+39", "Italy"], ["JP", "+81", "Japan"], ["CN", "+86", "China"], ["SG", "+65", "Singapore"], ["MY", "+60", "Malaysia"], ["MV", "+960", "Maldives"], ["NL", "+31", "Netherlands"], ["CH", "+41", "Switzerland"], ["CA", "+1", "Canada"]] as const;

function localDate(offset = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + offset));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function BookingModal({ open, onClose, context, defaults }: BookingModalProps) {
  const [checkIn, setCheckIn] = useState(localDate(1));
  const [checkOut, setCheckOut] = useState(localDate(2));
  const [guests, setGuests] = useState("2");
  const [rooms, setRooms] = useState<AvailableRoom[]>([]);
  const [roomId, setRoomId] = useState("");
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityMessage, setAvailabilityMessage] = useState("Choose dates and guests to check live availability.");
  const [notice, setNotice] = useState("");
  const [whatsAppLink, setWhatsAppLink] = useState("");
  const [countryCode, setCountryCode] = useState("+94");
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        const focusable = panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])');
        if (!focusable?.length) return;
        const first = focusable[0]; const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("input")?.focus());
    window.addEventListener("keydown", onKeyDown);
    document.body.classList.add("modal-open");
    return () => { window.removeEventListener("keydown", onKeyDown); document.body.classList.remove("modal-open"); returnFocusTo?.focus(); };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setRooms([]); setRoomId(""); setAvailabilityMessage("Choose a check-out date after check-in to check availability."); return;
    }
    const controller = new AbortController();
    const query = new URLSearchParams({ checkIn, checkOut, guests });
    setAvailabilityLoading(true); setAvailabilityMessage("Checking confirmed reservations…");
    fetch(`${API_BASE}/api/rooms/availability?${query}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Live availability is not configured yet.");
        const available = (data.rooms as AvailableRoom[]).filter((room) => room.available);
        setRooms(available); setRoomId(available[0]?.id ?? "");
        setAvailabilityMessage(available.length ? "Live availability checked. A request stays pending until the hotel confirms it." : "No available room was returned for these dates. You can still ask the hotel team.");
      })
      .catch((error: Error) => {
        if (error.name === "AbortError") return;
        setRooms([]); setRoomId(""); setAvailabilityMessage("Live availability is not configured. Continue to WhatsApp to ask the hotel team.");
      })
      .finally(() => { if (!controller.signal.aborted) setAvailabilityLoading(false); });
    return () => controller.abort();
  }, [open, checkIn, checkOut, guests]);

  useEffect(() => {
    if (context?.roomName && rooms.length) {
      const match = rooms.find((room) => room.name === context.roomName);
      if (match) setRoomId(match.id);
    }
  }, [context?.roomName, rooms]);

  if (!open) return null;
  const submitEnquiry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setNotice(""); setWhatsAppLink("");
    if (checkOut <= checkIn) { setNotice("Choose a check-out date after your check-in date."); return; }
    const values = new FormData(event.currentTarget);
    const guestName = String(values.get("guestName") ?? "").trim();
    const rawPhone = String(values.get("phone") ?? "").trim();
    const phoneDigits = rawPhone.replace(/\D/g, "");
    const phone = rawPhone.startsWith("+") ? `+${phoneDigits}` : `${countryCode}${phoneDigits.replace(/^0+/, "")}`;
    const email = String(values.get("email") ?? "").trim();
    const requests = String(values.get("requests") ?? "").trim() || "None";
    const roomName = context?.roomName ?? rooms.find((room) => room.id === roomId)?.name ?? "Please recommend a room";
    const whatsappWindow = window.open("about:blank", "_blank");
    if (whatsappWindow) whatsappWindow.opener = null;
    const openWhatsApp = (reference?: string) => {
      const lines = ["Hello SIUMI REST, I would like to enquire about a stay.", ...(context?.title ? [`Enquiry topic: ${context.title}`] : []), ...(reference ? [`Booking reference: ${reference}`, "Status: Pending hotel confirmation"] : []), `Name: ${guestName}`, `Phone: ${phone}`, `Email: ${email}`, `Room preference: ${roomName}`, `Guests: ${guests}`, `Check-in: ${checkIn}`, `Check-out: ${checkOut}`, `Special requests: ${requests}`, "Please confirm availability and rates. I understand this is not confirmed until the hotel replies."];
      const url = `https://wa.me/94783914902?text=${encodeURIComponent(lines.join("\n"))}`;
      setWhatsAppLink(url);
      if (whatsappWindow) whatsappWindow.location.href = url;
      return Boolean(whatsappWindow);
    };

    if (!roomId) {
      const opened = openWhatsApp();
      setNotice(opened ? "WhatsApp opened with your enquiry. Review the details and press Send; your stay is not confirmed." : "Use the WhatsApp link below to review and send your enquiry. Your stay is not confirmed.");
      return;
    }
    try {
      const response = await fetch(`${API_BASE}/api/reservations`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, guestName, phone, email, guests: Number(guests), checkIn, checkOut, specialRequests: requests === "None" ? "" : requests }),
      });
      const data = await response.json();
      if (response.status === 201) {
        if (data.notification?.status === "accepted") {
          whatsappWindow?.close();
          setNotice(`Request ${data.reservation.booking_reference} was saved as pending. The hotel notification was accepted by Meta; the hotel still needs to confirm your stay.`);
        } else {
          const opened = openWhatsApp(data.reservation.booking_reference);
          const reason = data.notification?.status === "failed" ? "Automatic hotel notification failed. " : "";
          setNotice(`${reason}Request ${data.reservation.booking_reference} was saved as pending. ${opened ? "WhatsApp is open; review and press Send." : "Use the WhatsApp link below to notify the hotel."} The stay is not confirmed.`);
        }
      } else if (response.status === 409) {
        whatsappWindow?.close(); setNotice(`${data.error} Choose another date or room.`);
      } else if (response.status === 503) {
        const opened = openWhatsApp();
        setNotice(opened ? "Online booking is not configured. WhatsApp opened for a manual enquiry; review and press Send." : "Online booking is not configured. Use the WhatsApp link below for a manual enquiry.");
      } else {
        whatsappWindow?.close(); setNotice(data.error || "The request could not be saved online. Please try again.");
      }
    } catch {
      const opened = openWhatsApp();
      setAvailabilityMessage("The booking service could not be reached. Your enquiry can still be sent manually.");
      setNotice(opened ? "The booking service could not be reached. WhatsApp opened for a manual enquiry; review and press Send." : "The booking service could not be reached. Use the WhatsApp link below for a manual enquiry.");
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={panel} className="booking-panel" role="dialog" aria-modal="true" aria-labelledby="booking-title">
        <div className="booking-topline"><span>SIUMI REST · NALLATHANNIYA</span><button type="button" className="icon-button" onClick={onClose} aria-label="Close reservation enquiry"><X size={20} /></button></div>
        <div className="booking-heading"><p className="eyebrow">A mountain stay, considered</p><h2 id="booking-title">{context?.title || defaults?.title || "Begin your enquiry"}</h2><p>{context?.message || defaults?.message || "Share your preferred dates and our team can confirm room options and rates."}</p></div>
        <form className="booking-form" onSubmit={submitEnquiry}>
          <label className="field"><span>{context?.roomName ? "Arrival date" : "Check-in"}</span><span className="field-with-icon"><CalendarDays size={16} /><input required type="date" min={localDate()} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} /></span></label>
          <label className="field"><span>{context?.roomName ? "Departure date" : "Check-out"}</span><span className="field-with-icon"><CalendarDays size={16} /><input required type="date" min={checkIn} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} /></span></label>
          <label className="field"><span>{context?.roomName ? "Guests for this room" : "Number of guests"}</span><select value={guests} onChange={(event) => setGuests(event.target.value)}><option value="1">1 guest</option><option value="2">2 guests</option><option value="3">3 guests</option><option value="4">4 guests</option><option value="5">5 guests</option></select></label>
          {context?.roomName ? <div className="field"><span>Your selected room</span><div className="selected-room-box">{context.roomName}<small>{rooms.find((room)=>room.id===roomId)?.price_per_night ? `${rooms.find((room)=>room.id===roomId)?.currency.trim()} ${rooms.find((room)=>room.id===roomId)?.price_per_night} / night` : "The hotel will confirm availability and rates."}</small></div></div> : <label className="field"><span>Available room</span><select value={roomId} onChange={(event) => setRoomId(event.target.value)} disabled={!rooms.length}><option value="">{availabilityLoading ? "Checking…" : rooms.length ? "Choose a room" : "Ask the hotel team"}</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.name}{room.price_per_night ? ` · ${room.currency.trim()} ${room.price_per_night} / night` : " · rate on request"}</option>)}</select></label>}
          <p className="availability-message" role="status" aria-live="polite">{availabilityMessage}</p>
          <label className="field field-wide"><span>Full name</span><input name="guestName" autoComplete="name" required placeholder="Your name" /></label>
          <label className="field"><span>Country code</span><select aria-label="Country calling code" value={countryCode} onChange={(event) => setCountryCode(event.target.value)}>{countryCodes.map(([country, code, name]) => <option key={`${country}-${code}`} value={code}>{name} ({code})</option>)}</select></label>
          <label className="field"><span>Contact number</span><input name="phone" type="tel" autoComplete="tel-national" inputMode="tel" required placeholder="Your number, without country code" /></label>
          <label className="field"><span>Email address</span><input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
          <label className="field field-wide"><span>Special requests <em>Optional</em></span><textarea name="requests" rows={3} placeholder="A note for our team" /></label>
          {notice && <p className="booking-notice" role="status" aria-live="polite">{notice}</p>}
          {whatsAppLink && <a className="whatsapp-fallback" href={whatsAppLink} target="_blank" rel="noopener noreferrer">Open WhatsApp enquiry</a>}
          <div className="booking-submit-row"><p>Requests are not confirmed until the hotel team replies.</p><button className="button button-gold" type="submit">{context?.submitLabel || defaults?.submitLabel || "Continue in WhatsApp"} <ArrowRight size={16} /></button></div>
        </form>
      </section>
    </div>
  );
}
