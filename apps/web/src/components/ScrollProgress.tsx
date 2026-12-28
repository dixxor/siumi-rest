import { useEffect, useRef } from "react";

export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const progress = max > 0 ? window.scrollY / max : 0;
        bar.current?.style.setProperty("transform", `scaleX(${Math.min(1, Math.max(0, progress))})`);
        document.documentElement.style.setProperty("--hero-parallax", `${Math.min(90, window.scrollY * 0.14)}px`);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);
  return <div className="scroll-progress-track" aria-hidden="true"><div ref={bar} className="scroll-progress-bar" /></div>;
}
