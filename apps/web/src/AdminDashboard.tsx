import { ArrowLeft, ArrowRight, BedDouble, CalendarDays, Images, LayoutDashboard, LogOut, Plus, Tag, FileText, Check, X, MessageCircle, Utensils } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { sampleDiningMenu } from "./content";
import { RoomEditor, GalleryEditor } from "./components/ContentEditors";

type AdminIdentity = { id: string; email: string; role: string };
type DashboardData = { reservations: { total: number; pending: number; confirmed: number; cancelled: number; completed: number }; rooms: { total: number; active: number }; recent: Array<{ booking_reference: string; guest_name: string; room_name: string; check_in: string; check_out: string; status: string }> };
type Reservation = { id: string; booking_reference: string; guest_name: string; contact_phone: string; email: string; room_name: string; guests: number; check_in: string; check_out: string; status: string; total_amount: string | null; currency: string; special_requests: string };
type Room = { id: string; slug: string; name: string; description: string; max_occupancy: number; price_per_night: string | null; currency: string; is_active: boolean; amenities: string[]; image_urls: string[] };
type Offer = { id: string; title: string; slug: string; description: string; starts_on: string | null; ends_on: string | null; is_active: boolean };
type GalleryItem = { id: string; image_url: string; alt_text: string; caption: string; category: string; is_published: boolean };
type DiningMenuItem = { id: string; category: string; name: string; description: string; price: string };
const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? window.location.origin : "http://localhost:4000");
const tabs = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "reservations", label: "Reservations", icon: CalendarDays },
  { key: "rooms", label: "Rooms", icon: BedDouble },
  { key: "offers", label: "Offers", icon: Tag },
  { key: "gallery", label: "Gallery", icon: Images },
  { key: "content", label: "Site content", icon: FileText },
  { key: "enquiry", label: "Enquiry form", icon: MessageCircle },
  { key: "dining-menu", label: "Dining menu", icon: Utensils },
];

async function adminRequest<T = Record<string, unknown>>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${API_BASE}/api/admin${path}`, { ...init, headers, credentials: "include" });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body as T;
}
function displayDate(value: string) { return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); }
function explainAdminError(reason: unknown) { const message = reason instanceof Error ? reason.message : "Sign in to continue."; return message === "Admin sign-in is not configured." ? "The admin needs a database connection first. Follow SUPABASE-SETUP.md in the project folder." : message; }

export default function AdminDashboard() {
  const [admin, setAdmin] = useState<AdminIdentity | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [credentials, setCredentials] = useState({ email: "", password: "" });
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [content, setContent] = useState<Array<{ content_key: string; content_value: object }>>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editingImage, setEditingImage] = useState<GalleryItem | null>(null);
  const [roomFormOpen, setRoomFormOpen] = useState(false);
  const [offerFormOpen, setOfferFormOpen] = useState(false);
  const [galleryFormOpen, setGalleryFormOpen] = useState(false);
  const [contentKey, setContentKey] = useState("");
  const [contentValue, setContentValue] = useState("{\n  \"heading\": \"\"\n}");
  const [enquiryCopy, setEnquiryCopy] = useState({ title: "Begin your enquiry", message: "Share your preferred dates and our team can confirm room options and rates.", submitLabel: "Continue in WhatsApp" });
  const [diningMenu, setDiningMenu] = useState<DiningMenuItem[]>(sampleDiningMenu);
  const [diningMenuIsSample, setDiningMenuIsSample] = useState(true);

  const visibleTabs = admin?.role === "content" ? tabs.filter((item) => item.key !== "overview" && item.key !== "reservations") : tabs;

  const loadTab = useCallback(async (activeTab: string) => {
    setLoading(true); setError("");
    try {
      if (activeTab === "overview") setDashboard(await adminRequest<DashboardData>("/dashboard"));
      if (activeTab === "reservations") {
        const query = new URLSearchParams(); if (filter !== "all") query.set("status", filter); if (search.trim()) query.set("q", search.trim()); if (dateFrom) query.set("from", dateFrom); if (dateTo) query.set("to", dateTo);
        const data = await adminRequest<{ reservations: Reservation[] }>(`/reservations?${query}`); setReservations(data.reservations);
      }
      if (activeTab === "rooms") setRooms((await adminRequest<{ rooms: Room[] }>("/rooms")).rooms);
      if (activeTab === "offers") setOffers((await adminRequest<{ offers: Offer[] }>("/offers")).offers);
      if (activeTab === "gallery") setGallery((await adminRequest<{ images: GalleryItem[] }>("/gallery")).images);
      if (["content", "enquiry", "dining-menu"].includes(activeTab)) {
        const items = (await adminRequest<{ content: Array<{ content_key: string; content_value: object }> }>("/content")).content;
        setContent(items);
        const saved = items.find((item) => item.content_key === "public.enquiry")?.content_value as Partial<typeof enquiryCopy> | undefined;
        if (saved) setEnquiryCopy((current) => ({ ...current, ...saved }));
        if (activeTab === "dining-menu") {
          const menu = items.find((item) => item.content_key === "public.dining-menu")?.content_value as { items?: DiningMenuItem[]; isSample?: boolean } | undefined;
          setDiningMenu(Array.isArray(menu?.items) ? menu.items : sampleDiningMenu);
          setDiningMenuIsSample(typeof menu?.isSample === "boolean" ? menu.isSample : !Array.isArray(menu?.items));
        }
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load this section."); }
    finally { setLoading(false); }
  }, [filter, search, dateFrom, dateTo]);

  useEffect(() => {
    adminRequest<{ admin: AdminIdentity }>("/session").then((result) => { setAdmin(result.admin); if (result.admin.role === "content") setTab("rooms"); }).catch((reason) => setError(explainAdminError(reason))).finally(() => setCheckingSession(false));
  }, []);
  useEffect(() => { if (admin) void loadTab(tab); }, [admin, tab, loadTab]);
  useEffect(() => {
    if (!success) return;
    const timeout = window.setTimeout(() => setSuccess(""), 4000);
    return () => window.clearTimeout(timeout);
  }, [success]);

  const mutate = async (path: string, method: string, value?: unknown) => {
    setError(""); setSuccess(""); setLoading(true);
    try { await adminRequest(path, { method, ...(value ? { body: JSON.stringify(value) } : {}) }); setSuccess("Changes saved."); await loadTab(tab); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The change could not be saved."); return false; }
    finally { setLoading(false); }
  };
  const updateDiningMenu = (update: (items: DiningMenuItem[]) => DiningMenuItem[]) => { setDiningMenuIsSample(false); setDiningMenu(update); };
  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setLoading(true);
    try { const result = await adminRequest<{ admin: AdminIdentity }>("/session", { method: "POST", body: JSON.stringify(credentials) }); setAdmin(result.admin); if (result.admin.role === "content") setTab("rooms"); setCredentials({ email: "", password: "" }); setSuccess("You are signed in."); }
    catch (reason) { setError(explainAdminError(reason)); }
    finally { setLoading(false); }
  };
  const logout = async () => { try { await adminRequest("/session", { method: "DELETE" }); } catch { /* Clear the local view even if the session has already expired. */ } setAdmin(null); setDashboard(null); setSuccess(""); setTab("overview"); };

  if (checkingSession) return <div className="admin-checking">Checking secure session…</div>;
  if (!admin) return <main className="admin-login-page"><a className="admin-back" href="/"><ArrowLeft size={15} /> Back to SIUMI REST</a><form className="admin-login-card" onSubmit={login}><img src="/brand/siumi-rest-logo.png" alt="SIUMI REST" /><p className="eyebrow">OWNER & STAFF ACCESS</p><h1>Admin sign in</h1><p className="admin-login-copy">Use an authorized account to manage reservations and hotel content.</p>{error && <div className="admin-alert" role="alert">{error}</div>}<label>Email address<input type="email" autoComplete="username" required value={credentials.email} onChange={(event) => setCredentials({ ...credentials, email: event.target.value })} /></label><label>Password<input type="password" autoComplete="current-password" required value={credentials.password} onChange={(event) => setCredentials({ ...credentials, password: event.target.value })} /></label><button className="admin-primary" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button><p className="admin-login-foot">Admin access is private. New owner accounts are created on the server.</p></form></main>;

  return <div className="admin-shell"><aside className="admin-sidebar"><a className="admin-brand" href="/"><img src="/brand/siumi-rest-logo.png" alt="SIUMI REST" /></a><p className="admin-sidebar-label">MANAGEMENT</p><nav>{visibleTabs.map(({ key, label, icon: Icon }) => <button className={tab === key ? "active" : ""} key={key} onClick={() => setTab(key)}><Icon size={17} />{label}</button>)}</nav><div className="admin-side-bottom"><span>{admin.email}<small>{admin.role}</small></span><button onClick={logout} aria-label="Sign out"><LogOut size={17} /></button></div></aside>
    <main className="admin-main"><header className="admin-topbar"><div><p className="eyebrow">SIUMI REST · MANAGEMENT</p><h1>{visibleTabs.find((item) => item.key === tab)?.label}</h1></div><a href="/" target="_blank" rel="noreferrer">View website <ArrowLeft size={14} /></a></header>{error && <div className="admin-alert" role="alert">{error}</div>}{success && <div className="admin-success" role="status">{success}</div>}
      {loading && <div className="admin-loading" aria-live="polite">Updating…</div>}
      {tab === "overview" && dashboard && <><div className="admin-metrics">{[["Reservations",dashboard.reservations.total],["Pending",dashboard.reservations.pending],["Confirmed",dashboard.reservations.confirmed],["Active rooms",dashboard.rooms.active]].map(([label,value])=><div className="admin-metric" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><section className="admin-card"><div className="admin-card-heading"><div><p className="eyebrow">LATEST ACTIVITY</p><h2>Recent reservations</h2></div><button className="admin-text-button" onClick={()=>setTab("reservations")}>View all <ArrowRight size={14}/></button></div><div className="admin-table-wrap"><table><thead><tr><th>Reference</th><th>Guest</th><th>Room</th><th>Dates</th><th>Status</th></tr></thead><tbody>{dashboard.recent.map((row)=><tr key={row.booking_reference}><td>{row.booking_reference}</td><td>{row.guest_name}</td><td>{row.room_name}</td><td>{displayDate(row.check_in)} – {displayDate(row.check_out)}</td><td><span className={`status-pill status-${row.status}`}>{row.status}</span></td></tr>)}{!dashboard.recent.length&&<tr><td colSpan={5}>No reservations have arrived yet.</td></tr>}</tbody></table></div></section></>}
      {tab === "reservations" && <section className="admin-card"><div className="admin-tools"><input aria-label="Search reservations" placeholder="Search guest or reference" value={search} onChange={(event)=>setSearch(event.target.value)} /><select aria-label="Filter reservations" value={filter} onChange={(event)=>setFilter(event.target.value)}><option value="all">All statuses</option><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option><option value="completed">Completed</option></select><label>Check-in from<input aria-label="Check-in from" type="date" value={dateFrom} onChange={(event)=>setDateFrom(event.target.value)} /></label><label>Through<input aria-label="Check-in through" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event)=>setDateTo(event.target.value)} /></label><button className="admin-outline" onClick={()=>void loadTab(tab)}>Refresh</button></div><div className="admin-table-wrap"><table><thead><tr><th>Reference / Guest</th><th>Stay</th><th>Room / Guests</th><th>Amount</th><th>Status</th><th>Update</th></tr></thead><tbody>{reservations.map((row)=><tr key={row.id}><td><strong>{row.booking_reference}</strong><small>{row.guest_name}<br/>{row.contact_phone}</small></td><td>{displayDate(row.check_in)}<small>to {displayDate(row.check_out)}</small></td><td>{row.room_name}<small>{row.guests} guests</small></td><td>{row.total_amount ? `${row.currency.trim()} ${row.total_amount}` : "On request"}</td><td><span className={`status-pill status-${row.status}`}>{row.status}</span></td><td><select aria-label={`Update ${row.booking_reference}`} value={row.status} onChange={(event)=>void mutate(`/reservations/${row.id}/status`,"PATCH",{status:event.target.value})}><option value="pending">Pending</option><option value="confirmed">Confirm</option><option value="cancelled">Cancel</option><option value="completed">Complete</option></select></td></tr>)}{!reservations.length&&<tr><td colSpan={6}>No reservations match this filter.</td></tr>}</tbody></table></div></section>}
      {tab === "rooms" && <section className="admin-card"><div className="admin-card-heading"><div><p className="eyebrow">ACCOMMODATION</p><h2>Room inventory</h2></div><button className="admin-primary admin-small" onClick={()=>setRoomFormOpen((value)=>!value)}><Plus size={15}/> Add room</button></div>{roomFormOpen&&<form className="admin-form-grid" onSubmit={async(event)=>{event.preventDefault();const f=new FormData(event.currentTarget);const saved=await mutate("/rooms","POST",{slug:f.get("slug"),name:f.get("name"),description:f.get("description"),maxOccupancy:Number(f.get("maxOccupancy")),pricePerNight:f.get("pricePerNight")?Number(f.get("pricePerNight")):null,currency:"LKR",amenities:String(f.get("amenities")??"").split(",").map((v)=>v.trim()).filter(Boolean),imageUrls:String(f.get("imageUrls")??"").split(",").map((v)=>v.trim()).filter(Boolean),isActive:true,sortOrder:0});if(saved)setRoomFormOpen(false);}}><label>Room name<input name="name" required/></label><label>Slug<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required/></label><label>Max guests<input name="maxOccupancy" type="number" min="1" max="30" required/></label><label>Price per night (LKR)<input name="pricePerNight" type="number" min="0" step="0.01"/></label><label className="span-two">Description<input name="description"/></label><label className="span-two">Amenities, comma separated<input name="amenities"/></label><label className="span-two">Photo paths or HTTPS image URLs, comma separated<input name="imageUrls" placeholder="/photos/room-brown-suite.webp"/><small>Use a local photo path from the supplied collection, such as /photos/room-brown-suite.webp.</small></label><button className="admin-primary">Save room</button></form>}{editingRoom&&<RoomEditor key={editingRoom.id} room={editingRoom} loading={loading} onCancel={()=>setEditingRoom(null)} onSave={(value)=>mutate(`/rooms/${editingRoom.id}`,"PUT",value)} />}<div className="admin-table-wrap"><table><thead><tr><th>Room</th><th>Capacity</th><th>Rate</th><th>Status</th><th>Action</th></tr></thead><tbody>{rooms.map((room)=><tr key={room.id}><td><strong>{room.name}</strong><small>{room.slug}{room.image_urls?.length ? ` · ${room.image_urls.length} photo(s)` : " · no photos"}</small></td><td>{room.max_occupancy}</td><td>{room.price_per_night?`${room.currency.trim()} ${room.price_per_night}`:"On request"}</td><td>{room.is_active?"Active":"Hidden"}</td><td><button className="admin-text-button" onClick={()=>{setRoomFormOpen(false);setEditingRoom(room);}}>Edit</button>{room.is_active&&<button className="admin-text-button danger" onClick={()=>void mutate(`/rooms/${room.id}`,"DELETE")}>Deactivate</button>}</td></tr>)}{!rooms.length&&<tr><td colSpan={5}>Add verified room information before opening live availability.</td></tr>}</tbody></table></div></section>}
      {tab === "offers" && <section className="admin-card"><div className="admin-card-heading"><div><p className="eyebrow">PROMOTIONS</p><h2>Offers & packages</h2></div><button className="admin-primary admin-small" onClick={()=>setOfferFormOpen((value)=>!value)}><Plus size={15}/> Add offer</button></div>{offerFormOpen&&<form className="admin-form-grid" onSubmit={async(event)=>{event.preventDefault();const f=new FormData(event.currentTarget);await mutate("/offers","POST",{title:f.get("title"),slug:f.get("slug"),description:f.get("description"),terms:"",startsOn:f.get("startsOn")||null,endsOn:f.get("endsOn")||null,pricePerNight:null,imageUrl:"",isActive:true,sortOrder:0});setOfferFormOpen(false);}}><label>Title<input name="title" required/></label><label>Slug<input name="slug" required/></label><label>Start date<input name="startsOn" type="date"/></label><label>End date<input name="endsOn" type="date"/></label><label className="span-two">Description<input name="description" required/></label><button className="admin-primary">Save offer</button></form>}<div className="admin-table-wrap"><table><thead><tr><th>Offer</th><th>Dates</th><th>Status</th><th>Action</th></tr></thead><tbody>{offers.map((offer)=><tr key={offer.id}><td><strong>{offer.title}</strong><small>{offer.slug}</small></td><td>{offer.starts_on?displayDate(offer.starts_on):"—"} to {offer.ends_on?displayDate(offer.ends_on):"—"}</td><td>{offer.is_active?"Active":"Hidden"}</td><td>{offer.is_active&&<button className="admin-text-button danger" onClick={()=>void mutate(`/offers/${offer.id}`,"DELETE")}>Deactivate</button>}</td></tr>)}{!offers.length&&<tr><td colSpan={4}>No offers yet.</td></tr>}</tbody></table></div></section>}
      {tab === "gallery" && <section className="admin-card"><div className="admin-card-heading"><div><p className="eyebrow">VISUAL LIBRARY</p><h2>Gallery images</h2></div><button className="admin-primary admin-small" onClick={()=>setGalleryFormOpen((value)=>!value)}><Plus size={15}/> Add image</button></div>{galleryFormOpen&&<form className="admin-form-grid" onSubmit={async(event)=>{event.preventDefault();const f=new FormData(event.currentTarget);const saved=await mutate("/gallery","POST",{imageUrl:f.get("imageUrl"),altText:f.get("altText"),caption:f.get("caption"),category:f.get("category"),isPublished:false,sortOrder:0});if(saved)setGalleryFormOpen(false);}}><label className="span-two">Local photo path or HTTPS image URL<input name="imageUrl" placeholder="/photos/room-brown-suite.webp" required/><small>Photos supplied for this site are available in /photos/.</small></label><label>Alt text<input name="altText" required/></label><label>Category<select name="category"><option value="property">Property</option><option value="rooms">Rooms</option><option value="dining">Dining</option><option value="destination">Destination</option></select></label><label className="span-two">Caption<input name="caption"/></label><button className="admin-primary">Add draft image</button></form>}{editingImage&&<GalleryEditor key={editingImage.id} image={editingImage} loading={loading} onCancel={()=>setEditingImage(null)} onSave={(value)=>mutate(`/gallery/${editingImage.id}`,"PUT",value)} />}<div className="admin-gallery-list">{gallery.map((image)=><article key={image.id}><img src={image.image_url} alt=""/><div><strong>{image.alt_text}</strong><span>{image.category} · {image.is_published?"Published":"Draft"}</span></div><button className="admin-outline" onClick={()=>{setGalleryFormOpen(false);setEditingImage(image);}}>Edit</button><button className="admin-outline" onClick={()=>void mutate(`/gallery/${image.id}`,"PUT",{isPublished:!image.is_published})}>{image.is_published?<X size={14}/>:<Check size={14}/>} {image.is_published?"Unpublish":"Publish"}</button></article>)}{!gallery.length&&<p className="admin-empty">Add a local photo path or HTTPS image URL, then publish it when ready.</p>}</div></section>}
      {tab === "enquiry" && <section className="admin-card content-editor"><p className="eyebrow">BOOKING EXPERIENCE</p><h2>Edit enquiry form</h2><p>Change the heading and message guests see when they open the reservation form. Room and dining buttons keep their own section-specific wording.</p><form onSubmit={async(event)=>{event.preventDefault();await mutate("/content/public.enquiry","PUT",{value:enquiryCopy});}}><label>Default form heading<input value={enquiryCopy.title} onChange={(event)=>setEnquiryCopy({...enquiryCopy,title:event.target.value})} maxLength={100} required /></label><label>Default introduction<textarea rows={3} value={enquiryCopy.message} onChange={(event)=>setEnquiryCopy({...enquiryCopy,message:event.target.value})} maxLength={500} required /></label><label>Submit button label<input value={enquiryCopy.submitLabel} onChange={(event)=>setEnquiryCopy({...enquiryCopy,submitLabel:event.target.value})} maxLength={60} required /></label><button className="admin-primary">Save enquiry wording</button></form></section>}
      {tab === "dining-menu" && <section className="admin-card content-editor"><div className="admin-card-heading"><div><p className="eyebrow">DINING CONTENT</p><h2>Edit the food menu</h2></div><button className="admin-outline" type="button" onClick={()=>updateDiningMenu((items)=>[...items,{id:crypto.randomUUID(),category:"Main",name:"",description:"",price:""}])}><Plus size={15}/> Add item</button></div><p>{diningMenuIsSample&&<strong className="sample-admin-warning">SAMPLE MENU · Do not publish as final until verified.</strong>} The starter menu is made up for preview. Edit and verify every dish and price with the hotel before treating it as the real menu. Changes appear in the guest-facing View menu panel.</p><div className="admin-menu-editor">{diningMenu.map((item,index)=><div className="admin-menu-row" key={item.id}><label>Category<input value={item.category} onChange={(event)=>updateDiningMenu((items)=>items.map((entry,i)=>i===index?{...entry,category:event.target.value}:entry))}/></label><label>Dish name<input value={item.name} onChange={(event)=>updateDiningMenu((items)=>items.map((entry,i)=>i===index?{...entry,name:event.target.value}:entry))}/></label><label>Description<input value={item.description} onChange={(event)=>updateDiningMenu((items)=>items.map((entry,i)=>i===index?{...entry,description:event.target.value}:entry))}/></label><label>Price<input value={item.price} onChange={(event)=>updateDiningMenu((items)=>items.map((entry,i)=>i===index?{...entry,price:event.target.value}:entry))}/></label><button className="admin-text-button danger" type="button" onClick={()=>updateDiningMenu((items)=>items.filter((_,i)=>i!==index))}>Remove</button></div>)}</div>{!diningMenu.length&&<p className="admin-empty">No menu items yet. Add dishes when the hotel’s menu is ready.</p>}<button className="admin-primary" type="button" onClick={()=>void mutate("/content/public.dining-menu","PUT",{value:{items:diningMenu,isSample:diningMenuIsSample}})}>Save food menu</button></section>}
      {tab === "content" && <section className="admin-card content-editor"><p className="eyebrow">EDITABLE WEBSITE DATA</p><h2>Site content</h2><p>Store approved content as a JSON object. Public pages should only publish information verified by the hotel.</p><div className="content-existing">{content.map((item)=><button key={item.content_key} onClick={()=>{setContentKey(item.content_key);setContentValue(JSON.stringify(item.content_value,null,2));}}><strong>{item.content_key}</strong><code>{JSON.stringify(item.content_value)}</code></button>)}</div><form onSubmit={async(event)=>{event.preventDefault();try{const value=JSON.parse(contentValue);await mutate(`/content/${encodeURIComponent(contentKey)}`,"PUT",{value});}catch{setError("Enter a valid JSON object before saving.");}}}><label>Content key<input value={contentKey} onChange={(event)=>setContentKey(event.target.value)} placeholder="home.introduction" required pattern="[a-z][a-z0-9_.-]{1,79}"/></label><label>JSON value<textarea rows={9} value={contentValue} onChange={(event)=>setContentValue(event.target.value)} spellCheck={false}/></label><button className="admin-primary">Save content</button></form></section>}
    </main></div>;
}





