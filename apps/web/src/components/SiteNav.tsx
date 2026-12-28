import { Menu, X } from "lucide-react";
import { useState } from "react";

type SiteNavProps = { onReserve: () => void };
const links = [["The stay", "#about"], ["Rooms", "#rooms"], ["Dining", "#dining"], ["Sri Pada", "#destination"], ["Gallery", "#gallery"], ["Contact", "#contact"]];

export function SiteNav({ onReserve }: SiteNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  return (
    <header className="site-header">
      <a className="brand-mark" href="#top" aria-label="SIUMI REST home" onClick={closeMenu}><img src="/brand/siumi-rest-logo.png" alt="SIUMI REST" /></a>
      <button className="menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="primary-navigation" aria-label={menuOpen ? "Close navigation" : "Open navigation"} onClick={() => setMenuOpen((open) => !open)}>
        {menuOpen ? <X size={21} /> : <Menu size={21} />}
      </button>
      <nav id="primary-navigation" className={`primary-navigation${menuOpen ? " is-open" : ""}`}>
        {links.map(([label, href]) => <a href={href} key={href} onClick={closeMenu}>{label}</a>)}
        <button className="nav-reserve" type="button" onClick={() => { closeMenu(); onReserve(); }}>Reserve</button>
      </nav>
    </header>
  );
}
