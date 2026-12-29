import { ArrowDown, ArrowDownRight, ArrowRight, ArrowUpRight, BedDouble, ChevronLeft, ChevronRight, Clock3, MapPin, Utensils, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BookingModal } from "./components/BookingModal";
import { Reveal } from "./components/Reveal";
import { SectionIntro } from "./components/SectionIntro";
import { SiteNav } from "./components/SiteNav";
import { ScrollProgress } from "./components/ScrollProgress";
import { galleryPreviews, roomPreviews, sampleDiningMenu, sriPadaImage } from "./content";

type PublicRoom = { id: string; name: string; description: string; max_occupancy: number; price_per_night: string | null; currency: string; image_urls: string[] };
type PublicGalleryImage = { alt_text: string; caption: string; image_url: string; category: string };
type GalleryPhoto = { title: string; image: string; kind: string };
type DiningMenuItem = { id: string; category: string; name: string; description: string; price: string };
const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? window.location.origin : "http://localhost:4000");

const navTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

function IntroOverlay({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (sessionStorage.getItem("siumi-intro-seen") || reduce) { onDone(); return; }
    const timer = window.setTimeout(() => { sessionStorage.setItem("siumi-intro-seen", "1"); onDone(); }, 1650);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return <div className="intro-overlay" aria-label="SIUMI REST introduction"><div className="intro-card"><img src="/brand/siumi-rest-logo.png" alt="SIUMI REST" /><span>A PLACE TO PAUSE</span></div><button type="button" onClick={() => { sessionStorage.setItem("siumi-intro-seen", "1"); onDone(); }}>Skip intro</button></div>;
}

function Lightbox({ index, photos, onClose, onMove }: { index: number | null; photos: GalleryPhoto[]; onClose: () => void; onMove: (direction: number) => void }) {
  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); if (event.key === "ArrowRight") onMove(1); if (event.key === "ArrowLeft") onMove(-1); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onClose, onMove]);
  if (index === null) return null;
  const photo = photos[index];
  return <div className="lightbox" role="dialog" aria-modal="true" aria-label="Gallery image" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><button className="icon-button lightbox-close" onClick={onClose} aria-label="Close gallery"><X /></button><button className="lightbox-arrow lightbox-prev" onClick={() => onMove(-1)} aria-label="Previous image"><ChevronLeft /></button><figure><img src={photo.image} alt={photo.title} /><figcaption><strong>{photo.title}</strong><span>{photo.kind}</span></figcaption></figure><button className="lightbox-arrow lightbox-next" onClick={() => onMove(1)} aria-label="Next image"><ChevronRight /></button></div>;
}

export default function HomePage() {
  const [bookingOpen, setBookingOpen] = useState(false);
  const [diningMenuOpen, setDiningMenuOpen] = useState(false);
  const [bookingContext, setBookingContext] = useState<{ title?: string; message?: string; roomName?: string; submitLabel?: string }>({});
  const [introOpen, setIntroOpen] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [managedRooms, setManagedRooms] = useState<PublicRoom[]>([]);
  const [managedGallery, setManagedGallery] = useState<PublicGalleryImage[]>([]);
  const [diningMenu, setDiningMenu] = useState<DiningMenuItem[]>(sampleDiningMenu);
  const [diningMenuIsSample, setDiningMenuIsSample] = useState(true);
  const [siteContent, setSiteContent] = useState<Record<string, Record<string, unknown>>>({});

  useEffect(() => {
    const controller = new AbortController();
    const load = async (path: string) => { const response = await fetch(`${API_BASE}/api/${path}`, { signal: controller.signal }); if (!response.ok) throw new Error("No published data"); return response.json(); };
    void Promise.allSettled([load("rooms"), load("gallery"), load("content/public")]).then(([roomResult, galleryResult, contentResult]) => {
      if (controller.signal.aborted) return;
      if (roomResult.status === "fulfilled") setManagedRooms(roomResult.value.rooms ?? []);
      if (galleryResult.status === "fulfilled") setManagedGallery(galleryResult.value.images ?? []);
      if (contentResult.status === "fulfilled") {
        const content = Object.fromEntries((contentResult.value.content ?? []).map((item: { content_key: string; content_value: Record<string, unknown> }) => [item.content_key, item.content_value]));
        setSiteContent(content);
        const items = content["public.dining-menu"]?.items;
        if (Array.isArray(items)) setDiningMenu(items as DiningMenuItem[]);
        const menu = content["public.dining-menu"];
        setDiningMenuIsSample(typeof menu?.isSample === "boolean" ? menu.isSample : !Array.isArray(items));
      }
    });
    return () => controller.abort();
  }, []);

  const publicRooms = managedRooms.length ? managedRooms.map((room, index) => ({ number: String(index + 1).padStart(2, "0"), title: room.name, detail: room.description || `Up to ${room.max_occupancy} guests`, price: room.price_per_night ? `${room.currency.trim()} ${room.price_per_night} / night` : "Rates on request", category: "ROOM COLLECTION", image: room.image_urls?.[0] || roomPreviews[index % roomPreviews.length].image, imageAlt: room.image_urls?.[0] ? `A SIUMI REST room, ${room.name}` : "Illustrative room mood image, not a SIUMI REST room" })) : roomPreviews.map((room) => ({ ...room, price: "Rates on request", category: "ROOM COLLECTION · PREVIEW" }));
  const activeGallery: GalleryPhoto[] = managedGallery.length ? managedGallery.map((image) => ({ title: image.caption || image.alt_text, image: image.image_url, kind: `${image.category} · SIUMI REST gallery` })) : galleryPreviews;
  const homeCopy = siteContent["public.home"] ?? {};
  const enquiryCopy = siteContent["public.enquiry"] ?? {};
  const copy = (key: string, fallback: string) => typeof homeCopy[key] === "string" ? homeCopy[key] as string : fallback;
  const closeIntro = useCallback(() => setIntroOpen(false), []);
  const moveLightbox = useCallback((direction: number) => setLightboxIndex((current) => current === null ? null : (current + direction + activeGallery.length) % activeGallery.length), [activeGallery.length]);

  return <>
    {introOpen && <IntroOverlay onDone={closeIntro} />}
    <ScrollProgress />
    <SiteNav onReserve={() => { setBookingContext({ title: "Begin your enquiry", message: "Tell us a little about the stay you have in mind.", submitLabel: "Send stay enquiry" }); setBookingOpen(true); }} />
    <main id="top">
      <section className="hero" aria-labelledby="hero-title">
        <img className="hero-image" src={sriPadaImage} alt="Sunrise seen from Sri Pada" fetchPriority="high" /><video className="hero-video" autoPlay muted loop playsInline poster={sriPadaImage} aria-hidden="true" onError={(event) => { event.currentTarget.style.display = "none"; }}><source src="/media/siumi-rest-hero.mp4" type="video/mp4" /></video>
        <div className="hero-grain" aria-hidden="true" />
        <div className="hero-tech-frame" aria-hidden="true"><span>CENTRAL HIGHLANDS · SRI LANKA</span><i /><span>MOUNTAIN AIR · NALLATHANNIYA</span></div>
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow"><MapPin size={13} /> NALLATHANNIYA · SRI LANKA</p>
          <h1 id="hero-title">{copy("heroLine", "A quieter")}<br /><em>{copy("heroHighlight", "threshold")}</em> {copy("heroTail", "to Sri Pada.")}</h1>
          <p className="hero-description">{copy("heroDescription", "A place to pause in the mountain village of Nallathanniya, at the foot of a remarkable journey.")}</p>
          <div className="hero-actions"><button className="button button-gold" onClick={() => { setBookingContext({ title: "Plan a stay near Sri Pada", message: "Tell us when you hope to visit and we’ll check the best options for your dates.", submitLabel: "Check stay options" }); setBookingOpen(true); }}>Enquire about a stay <ArrowRight size={16} /></button><button className="text-link text-link-light" onClick={() => navTo("about")}>Discover SIUMI REST <ArrowDownRight size={16} /></button></div>
        </div>
        <div className="hero-bottom"><span>01 / 05 &nbsp; THE HIGHLANDS</span><button onClick={() => navTo("about")} aria-label="Scroll to explore"><span>SCROLL TO EXPLORE</span><ArrowDown size={15} /></button><span>NEAR SRI PADA</span></div>
        <span className="hero-credit">Sri Pada/Adamspeak</span>
      </section>

      <section className="intro-section page-wrap" id="about">
        <Reveal><SectionIntro number="01" eyebrow="A PLACE TO PAUSE" title={<>Between the mountain<br />and the moment.</>} /></Reveal>
        <div className="intro-grid">
          <Reveal className="intro-image-wrap"><img src={sriPadaImage} alt="First light across mountain ridges from Sri Pada" loading="lazy" /><span className="image-label">Sri Pada · destination photograph</span><span className="image-index">FIG. 01</span></Reveal>
          <Reveal className="intro-story"><p className="story-kicker">NALLATHANNIYA, SRI LANKA</p><p className="story-lead">{copy("aboutLead", "Some journeys begin before dawn. SIUMI REST is a considered place to arrive, exhale, and prepare for the path ahead.")}</p><p className="story-copy">{copy("aboutBody", "Set in Nallathanniya near Sri Pada, our story belongs to the quiet hours around the climb: the evening before, the first light after, and the stillness of the highlands in between.")}</p><button className="text-link" onClick={() => navTo("destination")}>Explore the destination <ArrowRight size={16} /></button><div className="story-note"><span>02</span><span>Arrive slowly.<br />Leave with a story.</span></div></Reveal>
        </div>
      </section>

      <section className="rooms-section section-pad" id="rooms">
        <div className="page-wrap"><Reveal><SectionIntro number="02" eyebrow="ROOMS & REST" title="Space to settle in." description="An early rest before the climb, a soft landing afterwards. Explore our room collection; the hotel’s final room types, facilities and rates will be confirmed directly." /></Reveal>
          <div className="room-grid">{publicRooms.map((room, index) => <Reveal key={room.number} delay={index * 100} className="room-card"><div className="room-image"><img src={room.image} alt={room.imageAlt} loading="lazy" /><span className="preview-label">{room.imageAlt.startsWith("Illustrative") ? "ILLUSTRATIVE IMAGE" : "SIUMI REST · ROOM"}</span><span className="room-number">{room.number}</span></div><div className="room-card-body"><div><p className="eyebrow">{room.category}</p><h3>{room.title}</h3><p className="room-detail">{room.detail}</p><p className="room-price">{room.price}</p></div><button className="round-arrow" type="button" aria-label={`Enquire about ${room.title}`} onClick={() => { setBookingContext({ title: `Enquire about ${room.title}`, message: `Tell us when you’d like to stay in ${room.title}. We’ll confirm the room, rate, and availability with you.`, roomName: room.title, submitLabel: "Ask about this room" }); setBookingOpen(true); }}><ArrowUpRight size={18} /></button></div></Reveal>)}</div>
          <div className="rooms-footnote"><span><BedDouble size={15} /> {managedRooms.length ? "Room details supplied by the hotel" : "Room details are being prepared"}</span><button className="text-link" onClick={() => { setBookingContext({ title: "Find the right room", message: "Choose your dates and guest count. We’ll help match you with a suitable room.", submitLabel: "Find a suitable room" }); setBookingOpen(true); }}>Ask about a room <ArrowRight size={15} /></button></div>
        </div>
      </section>

      <section className="dining-section section-pad" id="dining">
        <div className="page-wrap dining-grid"><Reveal className="dining-copy"><SectionIntro number="03" eyebrow="AT THE TABLE" title={<>Good food,<br /><em>unhurried.</em></>} /><p className="body-copy">A meal before setting out. Something warm when you return. Discover the dining experience at SIUMI REST, with menus and service details shared by the hotel team.</p><button className="text-link" onClick={() => setDiningMenuOpen(true)}>View menu <ArrowRight size={16} /></button></Reveal><Reveal className="dining-visual"><img src="/photos/dining-area.webp" alt="Shared dining table at SIUMI REST" loading="lazy" /><div className="dining-visual-note"><Utensils size={17} /><span>Dining at SIUMI REST<br /><small>Shared dining area</small></span></div></Reveal></div>
      </section>

      <section className="destination-section" id="destination">
        <div className="destination-photo"><img src={sriPadaImage} alt="Sun rising across the mountain ranges near Sri Pada" loading="lazy" /></div><div className="destination-shade" />
        <Reveal className="destination-copy page-wrap"><p className="eyebrow">04 · THE JOURNEY NEARBY</p><h2>Where the<br /><em>island meets</em><br />the sky.</h2><p>Above Nallathanniya, Sri Pada draws pilgrims and travellers toward the first light. Its meaning crosses faiths; the climb asks for time, care, and a little wonder.</p><a className="text-link text-link-light" href="https://sripada.lk/" target="_blank" rel="noreferrer">Plan your visit with Sri Pada guidance <ArrowUpRight size={15} /></a><div className="destination-facts"><div><MapPin size={17} /><span><strong>Nallathanniya</strong><small>Hatton–Nallathanniya route</small></span></div><div><Clock3 size={17} /><span><strong>December – May</strong><small>Typical pilgrimage season; check current guidance</small></span></div></div></Reveal>
        <span className="destination-credit">Sri Pada sunrise</span>
      </section>

      <section className="gallery-section section-pad" id="gallery"><div className="page-wrap"><Reveal><SectionIntro number="05" eyebrow="A FEW MOMENTS" title="The view, in fragments." description={managedGallery.length ? "Images published by the hotel team." : "A selection of bedrooms, shared spaces, and facilities at SIUMI REST."} /></Reveal><div className="gallery-grid">{activeGallery.map((photo, index) => <Reveal className={`gallery-item gallery-item-${index + 1}`} key={photo.title}><button type="button" onClick={() => setLightboxIndex(index)} aria-label={`View ${photo.title} in gallery`}><img src={photo.image} alt={photo.title} loading="lazy" /><span className="gallery-overlay"><span>{photo.kind}</span><strong>{photo.title}</strong><ArrowUpRight size={19} /></span></button></Reveal>)}</div><p className="gallery-caption">{managedGallery.length ? "GALLERY IMAGES PUBLISHED BY THE HOTEL TEAM." : "PHOTOGRAPHS PROVIDED BY SIUMI REST."}</p></div></section>
      <section className="closing-section" id="contact"><div className="closing-mark" aria-hidden="true">S</div><Reveal><p className="eyebrow">A PLACE IN THE HIGHLANDS · CONTACT US</p><h2>Let the journey<br /><em>begin gently.</em></h2><p>Ask us about rooms, rates, dining, or planning your visit to Sri Pada. Our team will help you prepare for your stay.</p><div className="contact-actions closing-actions"><a className="button button-gold" href="https://wa.me/94783914902" target="_blank" rel="noopener noreferrer">Contact us on WhatsApp <ArrowUpRight size={16} /></a><button className="button button-outline closing-reserve-button" onClick={() => { setBookingContext({ title: "Send a stay request", message: "Share your travel dates and any questions for our team.", submitLabel: "Send request" }); setBookingOpen(true); }}>Start a reservation enquiry <ArrowRight size={16} /></button></div><span className="closing-contact-number">+94 78 391 4902 · NALLATHANNIYA, SRI LANKA</span></Reveal></section>
    </main>
    <footer className="site-footer"><div className="footer-top"><a className="footer-logo" href="#top"><img src="/brand/siumi-rest-logo.png" alt="SIUMI REST" /></a><p>A considered stay<br />in Nallathanniya, Sri Lanka.</p><nav className="footer-navigation" aria-label="Footer navigation"><a href="#about">The stay</a><a href="#rooms">Rooms</a><a href="#dining">Dining</a><a href="#destination">Sri Pada</a><a href="#contact">Contact</a></nav><a className="footer-contact" href="https://wa.me/94783914902" target="_blank" rel="noreferrer"><span>RESERVATIONS & ENQUIRIES</span><strong>+94 78 391 4902 <ArrowUpRight size={15} /></strong></a></div><div className="footer-bottom"><span>© {new Date().getFullYear()} SIUMI REST</span><span>MADE FOR THE MOUNTAIN MOMENT</span><a href="https://commons.wikimedia.org/wiki/File:A_view_of_the_sunrise.jpg" target="_blank" rel="noreferrer">Dinoda Siyumi ta addreii </a></div></footer>
    <BookingModal open={bookingOpen} onClose={() => setBookingOpen(false)} context={bookingContext} defaults={{ title: String(enquiryCopy.title || "Begin your enquiry"), message: String(enquiryCopy.message || "Share your preferred dates and our team can confirm room options and rates."), submitLabel: String(enquiryCopy.submitLabel || "Continue in WhatsApp") }} />
    {diningMenuOpen && <div className="lightbox dining-menu-backdrop" role="presentation" onMouseDown={(event)=>event.target===event.currentTarget&&setDiningMenuOpen(false)}><section className="dining-menu-panel" role="dialog" aria-modal="true" aria-labelledby="dining-menu-title"><button className="icon-button dining-menu-close" type="button" onClick={()=>setDiningMenuOpen(false)} aria-label="Close food menu"><X /></button><p className="eyebrow">SIUMI REST · AT THE TABLE</p><h2 id="dining-menu-title">Dining menu</h2>{diningMenuIsSample&&<p className="sample-menu-notice">SAMPLE MENU · Dishes and prices are examples. Please confirm them with the hotel before publishing.</p>}{diningMenu.length?diningMenu.map((item)=><article className="dining-menu-item" key={item.id}><div><span>{item.category}</span><h3>{item.name}</h3><p>{item.description}</p></div>{item.price&&<strong>{item.price}</strong>}</article>):<p className="dining-menu-empty">Our food menu is being prepared. Please contact the hotel team for today’s dishes and prices.</p>}<a className="button button-gold" href="https://wa.me/94783914902" target="_blank" rel="noopener noreferrer">Ask about today’s menu <ArrowUpRight size={15}/></a></section></div>}
    <Lightbox index={lightboxIndex} photos={activeGallery} onClose={() => setLightboxIndex(null)} onMove={moveLightbox} />
  </>;
}








