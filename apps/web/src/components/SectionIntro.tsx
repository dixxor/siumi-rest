import type { ReactNode } from "react";
type SectionIntroProps = { number: string; eyebrow: string; title: ReactNode; description?: string; light?: boolean };
export function SectionIntro({ number, eyebrow, title, description, light = false }: SectionIntroProps) {
  return <div className={`section-intro${light ? " section-intro-light" : ""}`}><span className="section-number">{number}</span><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>{description && <p className="section-description">{description}</p>}</div>;
}

