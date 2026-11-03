"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, Coffee, Pause, Play } from "lucide-react";
import type { DrinkSceneHandle } from "./drink-scene";
import Club from "./club";
import { Brand } from "./ui";
import { BRAND_NAME } from "../lib/model";
import "./welcome.css";

type Phase = "welcome" | "leaving" | "menu";
type SceneStyle = CSSProperties & { [key: `--${string}`]: string | number };

const TRANSITION_MS = 1250;

function DrinkScene({ paused, leaving }: { paused: boolean; leaving: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<DrinkSceneHandle | null>(null);
  const current = useRef({ paused, leaving, reduced: false });
  current.current.paused = paused; current.current.leaving = leaving;
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    current.current.reduced = reduced.matches;
    const change = () => { current.current.reduced = reduced.matches; engine.current?.update({ ...current.current }); };
    reduced.addEventListener("change", change);
    // WebGL is loaded only in the browser, independently of the order flow.
    import("./drink-scene").then(({ createDrinkScene }) => {
      if (cancelled || !host.current) return;
      engine.current = createDrinkScene(host.current, { ...current.current });
    }).catch(() => { if (!cancelled) setUnavailable(true); });
    return () => { cancelled = true; reduced.removeEventListener("change", change); engine.current?.dispose(); engine.current = null; };
  }, []);
  useEffect(() => { engine.current?.update({ ...current.current }); }, [paused, leaving]);

  return <div className={`welcome-art${unavailable ? " is-static" : ""}`}>
    <div className="welcome-halo" />
    <div className="welcome-orbit" aria-hidden="true" />
    <div className="welcome-art-caption"><span /> YOUR DAILY LITTLE JOY</div>
    <div className="welcome-object-stage">
      <div ref={host} className="welcome-webgl" tabIndex={unavailable ? -1 : 0} role="group" aria-label="Các ly nước 3D tương tác" />
      <img className="welcome-cutout" src="/welcome-matcha-cutout.webp" alt="" aria-hidden="true" width={600} height={900} decoding="async" draggable={false} />
    </div>
    <div className="welcome-object-shadows" aria-hidden="true"><i /><i /><i /></div>
    <div className="welcome-flavor-labels" aria-hidden="true"><span>Cà phê</span><span>Matcha</span><span>Trà sữa</span></div>
  </div>;
}

export default function Welcome() {
  const [phase, setPhase] = useState<Phase>("welcome");
  const [paused, setPaused] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [origin, setOrigin] = useState({ x: "50%", y: "65%" });
  const [frame, setFrame] = useState({ top: "0px", height: "100svh", width: "100%" });
  const screen = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const enterButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Prepare the existing menu behind the welcome screen, without exposing its controls.
    const timer = window.setTimeout(() => setPrepared(true), 350);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (phase !== "leaving") return;
    const previousOverflow = document.body.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;
    if (window.innerWidth > document.documentElement.clientWidth) document.documentElement.style.scrollbarGutter = "stable";
    document.body.style.overflow = "hidden";
    const restoreScroll = () => { document.body.style.overflow = previousOverflow; document.documentElement.style.scrollbarGutter = previousGutter; };
    // Restore natural scrollbar width behind the opaque wash, before the menu appears.
    const scrollTimer = window.setTimeout(restoreScroll, TRANSITION_MS * .54);
    // Finish even if animations are disabled, interrupted, or the tab is backgrounded.
    const timer = window.setTimeout(() => setPhase("menu"), TRANSITION_MS);
    return () => { window.clearTimeout(timer); window.clearTimeout(scrollTimer); restoreScroll(); };
  }, [phase]);

  useEffect(() => {
    if (phase !== "menu") return;
    window.scrollTo({ top: 0, behavior: "instant" });
    const heading = menu.current?.querySelector("h1");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  }, [phase]);

  function enter() {
    if (phase !== "welcome") return;
    const bounds = enterButton.current?.getBoundingClientRect();
    if (bounds) setOrigin({ x: `${bounds.left + bounds.width / 2}px`, y: `${bounds.top + bounds.height / 2}px` });
    const screenBounds = screen.current?.getBoundingClientRect();
    if (screenBounds) setFrame({ top: `${screenBounds.top}px`, height: `${screenBounds.height}px`, width: `${screenBounds.width}px` });
    setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "menu" : "leaving");
  }

  return <div className="welcome-experience" style={{ "--welcome-duration": `${TRANSITION_MS}ms`, "--reveal-x": origin.x, "--reveal-y": origin.y, "--welcome-top": frame.top, "--welcome-height": frame.height, "--welcome-width": frame.width } as SceneStyle}>
    {phase !== "menu" && <div ref={screen} className={`welcome-screen${paused ? " is-paused" : ""}${phase === "leaving" ? " is-leaving" : ""}`} inert={phase === "leaving"} aria-hidden={phase === "leaving" ? true : undefined}>
      <div className="welcome-watermark" aria-hidden="true">{BRAND_NAME}</div>
      <header className="welcome-header"><Brand /><a className="welcome-admin" href="/admin">Quản lý <ArrowUpRight size={14} /></a></header>
      <main className="welcome-main">
        <div className="welcome-story">
          <p className="welcome-eyebrow"><span /> TRẠM DỪNG CHO MỘT NGÀY VUI</p>
          <h1>Một ly ngon.<br /><em>Một ngày vui.</em></h1>
          <p className="welcome-description">Chọn món đúng gu, nhâm nhi cùng nhau.<br />Uống nhanh rồi chạy sản lượng SS28</p>
        </div>
        <DrinkScene paused={paused} leaving={phase === "leaving"} />
        <div className="welcome-actions">
          <button ref={enterButton} className="welcome-enter" onClick={enter} disabled={phase !== "welcome"}><span>Đặt nước ngay</span><span className="welcome-enter-icon"><ArrowUpRight size={22} strokeWidth={1.6} /></span></button>
          <p><Coffee size={14} strokeWidth={1.5} /> Chỉ cần tên bạn. Một chạm là vào menu.</p>
        </div>
      </main>
      <footer className="welcome-footer"><span>CHÚT KẾT NỐI TRONG MỖI LY NGON</span><button className="welcome-motion" onClick={() => setPaused(value => !value)} aria-pressed={paused} aria-label={paused ? "Bật hiệu ứng chuyển động" : "Tạm dừng hiệu ứng chuyển động"}>{paused ? <Play size={13} /> : <Pause size={13} />}<span>{paused ? "Bật hiệu ứng" : "Tạm dừng hiệu ứng"}</span></button></footer>
    </div>}
    {phase === "leaving" && <div className="welcome-transition-wash" aria-hidden="true" />}
    {(prepared || phase !== "welcome") && <div ref={menu} className={`welcome-order${phase === "welcome" ? " is-waiting" : phase === "leaving" ? " is-entering" : ""}`} inert={phase !== "menu"} aria-hidden={phase !== "menu" ? true : undefined}><Club initialView="menu" /></div>}
  </div>;
}
