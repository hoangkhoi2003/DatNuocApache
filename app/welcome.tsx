"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import Club from "./club";
import { Brand } from "./ui";
import { FestiveMotionButton, useFestiveMotion } from "./festive";
import { WelcomeSound } from "./welcome-holiday";
import "./welcome.css";

type Phase = "welcome" | "leaving" | "menu";
type SceneStyle = CSSProperties & { [key: `--${string}`]: string | number };

type HolidaySlide = {
  id: string;
  label: string;
  image: string;
  alt: string;
  bg: string;
  scrimRgb: string;
  desktopPos: string;
  mobilePos: string;
};

const TRANSITION_MS = 1120;
const WIPE_DURATION_MS = 970;
const AUTOPLAY_INTERVAL_MS = 6500;
const INTERACTION_PAUSE_MS = 12000;

// Measured smooth curtain-wipe coverage knots from MotionSites Smoothie Slider
const WIPE_T = [0, 0.031, 0.134, 0.206, 0.278, 0.34, 0.412, 0.485, 0.546, 0.583, 0.62, 0.69, 0.79, 0.85, 0.93, 1];
const WIPE_C = [0, 0.006, 0.012, 0.023, 0.047, 0.07, 0.105, 0.158, 0.246, 0.55, 0.825, 0.9, 0.94, 0.956, 0.975, 1];

const SLIDES: readonly HolidaySlide[] = [
  {
    id: "juice",
    label: "Nước trái cây",
    image: "/noel-light-juice.jpg",
    alt: "Ly nước trái cây cam đỏ nam việt quất trên đĩa đồng cùng cành thông phủ tuyết và quả châu vàng trong ánh nắng Giáng Sinh",
    bg: "#faf6ee",
    scrimRgb: "250, 246, 238",
    desktopPos: "74% 52%",
    mobilePos: "92% 46%",
  },
  {
    id: "boba",
    label: "Trà sữa",
    image: "/noel-light-boba.jpg",
    alt: "Ly trà sữa trân châu đường nâu ống hút vàng đồng cùng cành thông phủ tuyết, cam sấy và quả châu vàng Giáng Sinh",
    bg: "#f8f3ea",
    scrimRgb: "248, 243, 234",
    desktopPos: "72% 52%",
    mobilePos: "82% 48%",
  },
  {
    id: "coffee",
    label: "Cà phê",
    image: "/noel-light-coffee.jpg",
    alt: "Ly cà phê sữa đá cốc pha lê cắt giác cùng thanh quế, hoa hồi, cành thông phủ tuyết và ruy băng đỏ Giáng Sinh",
    bg: "#f7f3ec",
    scrimRgb: "247, 243, 236",
    desktopPos: "72% 52%",
    mobilePos: "80% 50%",
  },
];

function sampleWipeCurve(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  for (let i = 0; i < WIPE_T.length - 1; i++) {
    if (t <= WIPE_T[i + 1]) {
      const k = (t - WIPE_T[i]) / (WIPE_T[i + 1] - WIPE_T[i]);
      const smooth = k * k * (3 - 2 * k);
      return WIPE_C[i] + (WIPE_C[i + 1] - WIPE_C[i]) * smooth;
    }
  }
  return 1;
}

function StarCorner({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 0.5L9.1 6.9L15.5 8L9.1 9.1L8 15.5L6.9 9.1L0.5 8L6.9 6.9L8 0.5Z" fill="currentColor" />
    </svg>
  );
}

function SunlitGarland() {
  const accents = [
    { cx: 165, cy: 19, kind: "gold", delay: "0s" },
    { cx: 330, cy: 27, kind: "berry", delay: "0.7s" },
    { cx: 510, cy: 17, kind: "gold", delay: "1.3s" },
    { cx: 695, cy: 23, kind: "gold", delay: "0.4s" },
    { cx: 880, cy: 16, kind: "berry", delay: "1.1s" },
    { cx: 1065, cy: 25, kind: "gold", delay: "1.7s" },
    { cx: 1255, cy: 18, kind: "gold", delay: "0.55s" },
  ] as const;

  return (
    <svg
      className="noel-garland"
      viewBox="0 0 1440 44"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="sunlit-gold-glow">
          <stop offset="0%" stopColor="#D7A74F" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#E6C57D" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#E6C57D" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d="M-20 4 Q 250 38, 530 14 T 1060 22 T 1460 6"
        stroke="rgba(173, 132, 61, 0.28)"
        strokeWidth="1"
      />
      {accents.map((a, i) => (
        <g key={i} className="noel-bulb" style={{ animationDelay: a.delay }}>
          {a.kind === "gold" ? (
            <>
              <circle cx={a.cx} cy={a.cy} r={10} fill="url(#sunlit-gold-glow)" />
              <circle cx={a.cx} cy={a.cy} r={2.4} fill="#C6963F" />
              <circle cx={a.cx - 0.6} cy={a.cy - 0.6} r={0.9} fill="#FFFDF5" />
            </>
          ) : (
            <>
              <circle cx={a.cx} cy={a.cy} r={3.1} fill="#9F2739" />
              <circle cx={a.cx - 0.9} cy={a.cy - 0.9} r={1} fill="#F9DCE0" opacity="0.85" />
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

function LightSnowCanvas({ paused, leaving }: { paused: boolean; leaving: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ paused, leaving });
  stateRef.current = { paused, leaving };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reducedQuery.matches;
    const onReducedChange = () => {
      reduced = reducedQuery.matches;
    };
    reducedQuery.addEventListener("change", onReducedChange);

    let width = 0;
    let height = 0;
    let dpr = 1;
    let pointerWind = 0;
    let targetWind = 0;

    type Mote = {
      x: number;
      y: number;
      r: number;
      vy: number;
      vx: number;
      phase: number;
      sway: number;
      alpha: number;
      kind: "snow" | "gold" | "star";
    };

    const motes: Mote[] = [];
    const seed = (w: number, h: number) => {
      motes.length = 0;
      const compact = w < 720;
      const count = compact ? 22 : 50;
      for (let i = 0; i < count; i++) {
        const kind: Mote["kind"] = i < (compact ? 4 : 10) ? "star" : i < (compact ? 10 : 22) ? "gold" : "snow";
        const depth = Math.random();
        motes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: kind === "star" ? 2.2 + Math.random() * 2.0 : kind === "gold" ? 1.5 + Math.random() * 2.4 : 1.5 + depth * 2.5,
          vy: kind === "star" ? 8 + Math.random() * 9 : 11 + depth * 18,
          vx: (Math.random() - 0.5) * 6,
          phase: Math.random() * Math.PI * 2,
          sway: 0.35 + Math.random() * 0.8,
          alpha: kind === "star" ? 0.25 + Math.random() * 0.22 : kind === "gold" ? 0.2 + Math.random() * 0.22 : 0.5 + depth * 0.34,
          kind,
        });
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed(width, height);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetWind = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 16;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const render = (dt: number, elapsed: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      pointerWind += (targetWind - pointerWind) * Math.min(1, dt * 3);

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        if (animate) {
          const drift = Math.sin(elapsed * m.sway + m.phase) * 8;
          m.y += m.vy * dt;
          m.x += (m.vx + drift + pointerWind * 0.45) * dt;
          if (m.y > height + 16) {
            m.y = -12;
            m.x = Math.random() * width;
          }
          if (m.x < -18) m.x = width + 16;
          if (m.x > width + 18) m.x = -16;
        }

        if (m.kind === "star") {
          const twinkle = animate ? 0.55 + 0.45 * Math.sin(elapsed * 1.8 + m.phase) : 0.85;
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.fillStyle = `rgba(182, 138, 60, ${(m.alpha * twinkle).toFixed(3)})`;
          ctx.beginPath();
          const s = m.r;
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(0, 0, s, 0);
          ctx.quadraticCurveTo(0, 0, 0, s);
          ctx.quadraticCurveTo(0, 0, -s, 0);
          ctx.quadraticCurveTo(0, 0, 0, -s);
          ctx.fill();
          ctx.restore();
        } else if (m.kind === "gold") {
          const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2);
          grad.addColorStop(0, `rgba(202, 158, 76, ${m.alpha.toFixed(3)})`);
          grad.addColorStop(1, "rgba(202, 158, 76, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${m.alpha.toFixed(3)})`;
          ctx.shadowColor = "rgba(120, 108, 86, 0.2)";
          ctx.shadowBlur = 4;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    };

    render(0.016, 0, false);

    let raf = 0;
    let prev = performance.now();
    let elapsed = 0;
    const loop = (now: number) => {
      raf = window.requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      if (document.hidden || stateRef.current.leaving) return;
      const animate = !stateRef.current.paused && !reduced;
      if (!animate) return;
      elapsed += dt;
      render(dt, elapsed, true);
    };
    raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      reducedQuery.removeEventListener("change", onReducedChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="noel-snow-canvas" aria-hidden="true" />;
}

export default function Welcome() {
  const [phase, setPhase] = useState<Phase>("welcome");
  const { paused } = useFestiveMotion();
  const [prepared, setPrepared] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pillRect, setPillRect] = useState({ left: 0, width: 0, ready: false });
  const [origin, setOrigin] = useState({ x: "30%", y: "62%" });
  const [frame, setFrame] = useState({ top: "0px", height: "100svh", width: "100%" });
  const [wipeState, setWipeState] = useState<{
    from: number;
    to: number;
    dir: 1 | -1;
    cover: number;
    inProgress: number;
  } | null>(null);

  const screenRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const enterButtonRef = useRef<HTMLButtonElement>(null);
  const mediaLayerRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const wipeRafRef = useRef<number>(0);
  const activeIndexRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const lastInteractRef = useRef(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  activeIndexRef.current = activeIndex;
  const shownTabIndex = wipeState ? wipeState.to : activeIndex;

  // Measure active drink tab so the dark-pine indicator pill glides smoothly
  const syncTabPill = useCallback(() => {
    const container = tabsRef.current;
    const btn = tabButtonRefs.current[shownTabIndex];
    if (!container || !btn) return;
    setPillRect({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [shownTabIndex]);

  useLayoutEffect(() => {
    syncTabPill();
  }, [syncTabPill]);

  useEffect(() => {
    const container = tabsRef.current;
    if (!container) return;
    const ro = new ResizeObserver(syncTabPill);
    ro.observe(container);
    if (document.fonts) void document.fonts.ready.then(syncTabPill);
    return () => ro.disconnect();
  }, [syncTabPill]);

  useEffect(() => {
    SLIDES.forEach((slide) => {
      const img = new Image();
      img.decoding = "async";
      img.src = slide.image;
    });
    const timer = window.setTimeout(() => setPrepared(true), 350);
    return () => window.clearTimeout(timer);
  }, []);

  // Subtle pointer parallax on desktop mouse
  useEffect(() => {
    if (phase !== "welcome" || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * -12;
      ty = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * -7;
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
    };

    const tick = () => {
      raf = window.requestAnimationFrame(tick);
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      if (mediaLayerRef.current) {
        mediaLayerRef.current.style.setProperty("--px", `${cx.toFixed(2)}px`);
        mediaLayerRef.current.style.setProperty("--py", `${cy.toFixed(2)}px`);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, [phase, paused]);

  const goToSlide = useCallback((nextIndex: number, explicitDir?: 1 | -1, fromUser = false) => {
    const normalized = ((nextIndex % SLIDES.length) + SLIDES.length) % SLIDES.length;
    const current = activeIndexRef.current;
    if (normalized === current || isAnimatingRef.current) return;
    if (fromUser) lastInteractRef.current = performance.now();

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setActiveIndex(normalized);
      return;
    }

    const dir: 1 | -1 = explicitDir ?? (normalized > current ? 1 : -1);
    isAnimatingRef.current = true;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / WIPE_DURATION_MS);
      const c = sampleWipeCurve(t);
      const rawIn = Math.min(1, Math.max(0, (t - 0.36) / 0.64));
      const inProgress = 1 - (1 - rawIn) * (1 - rawIn);

      if (t >= 1) {
        isAnimatingRef.current = false;
        setActiveIndex(normalized);
        setWipeState(null);
        return;
      }

      setWipeState({ from: current, to: normalized, dir, cover: c, inProgress });
      wipeRafRef.current = window.requestAnimationFrame(step);
    };

    window.cancelAnimationFrame(wipeRafRef.current);
    setWipeState({ from: current, to: normalized, dir, cover: 0, inProgress: 0 });
    wipeRafRef.current = window.requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    return () => window.cancelAnimationFrame(wipeRafRef.current);
  }, []);

  useEffect(() => {
    if (phase !== "welcome" || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const id = window.setInterval(() => {
      if (document.hidden || isAnimatingRef.current) return;
      if (performance.now() - lastInteractRef.current < INTERACTION_PAUSE_MS) return;
      goToSlide(activeIndexRef.current + 1, 1, false);
    }, AUTOPLAY_INTERVAL_MS);

    return () => window.clearInterval(id);
  }, [phase, paused, goToSlide]);

  useEffect(() => {
    if (phase !== "welcome") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goToSlide(activeIndexRef.current + 1, 1, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToSlide(activeIndexRef.current - 1, -1, true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, goToSlide]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const previousOverflow = document.body.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;
    if (window.innerWidth > document.documentElement.clientWidth) {
      document.documentElement.style.scrollbarGutter = "stable";
    }
    document.body.style.overflow = "hidden";
    const restoreScroll = () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.scrollbarGutter = previousGutter;
    };
    const scrollTimer = window.setTimeout(restoreScroll, TRANSITION_MS * 0.54);
    const timer = window.setTimeout(() => setPhase("menu"), TRANSITION_MS);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(scrollTimer);
      restoreScroll();
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "menu") return;
    window.scrollTo({ top: 0, behavior: "instant" });
    const heading = menuRef.current?.querySelector("h1");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  }, [phase]);

  function enter() {
    if (phase !== "welcome") return;
    const bounds = enterButtonRef.current?.getBoundingClientRect();
    if (bounds) {
      setOrigin({
        x: `${bounds.left + bounds.width / 2}px`,
        y: `${bounds.top + bounds.height / 2}px`,
      });
    }
    const screenBounds = screenRef.current?.getBoundingClientRect();
    if (screenBounds) {
      setFrame({
        top: `${screenBounds.top}px`,
        height: `${screenBounds.height}px`,
        width: `${screenBounds.width}px`,
      });
    }
    setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "menu" : "leaving");
  }

  function onPointerDownStage(e: React.PointerEvent<HTMLDivElement>) {
    if (e.target instanceof Element && e.target.closest("button, a")) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  }

  function onPointerUpStage(e: React.PointerEvent<HTMLDivElement>) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) goToSlide(activeIndexRef.current + 1, 1, true);
      else goToSlide(activeIndexRef.current - 1, -1, true);
    }
  }

  const displayIndex = wipeState ? (wipeState.cover > 0.45 ? wipeState.to : wipeState.from) : activeIndex;
  const activeSlide = SLIDES[displayIndex];

  return (
    <div
      className="welcome-experience"
      style={
        {
          "--welcome-duration": `${TRANSITION_MS}ms`,
          "--reveal-x": origin.x,
          "--reveal-y": origin.y,
          "--welcome-top": frame.top,
          "--welcome-height": frame.height,
          "--welcome-width": frame.width,
        } as SceneStyle
      }
    >
      {phase !== "menu" && (
        <div
          ref={screenRef}
          className={`welcome-screen${paused ? " is-paused" : ""}${phase === "leaving" ? " is-leaving" : ""}`}
          style={
            {
              "--scene-bg": activeSlide.bg,
              "--scrim-rgb": activeSlide.scrimRgb,
            } as SceneStyle
          }
          onPointerDown={onPointerDownStage}
          onPointerUp={onPointerUpStage}
          inert={phase === "leaving"}
          aria-hidden={phase === "leaving" ? true : undefined}
        >
          {/* Full-bleed sunlit Christmas photographic showcase */}
          <div ref={mediaLayerRef} className="noel-stage" aria-hidden="true">
            {SLIDES.map((slide, idx) => {
              const isOutgoing = wipeState?.from === idx;
              const isIncoming = wipeState?.to === idx;
              const isCurrentResting = !wipeState && activeIndex === idx;
              const visible = isCurrentResting || isOutgoing || isIncoming;

              let clipPath: string | undefined;
              let transform = "translate3d(var(--px, 0px), var(--py, 0px), 0) scale(1.03)";
              let zIndex = 0;

              if (isOutgoing && wipeState) {
                const pct = (wipeState.cover * 100).toFixed(3);
                clipPath =
                  wipeState.dir === 1
                    ? `inset(0 ${pct}% 0 0)`
                    : `inset(0 0 0 ${pct}%)`;
                const driftX = (-wipeState.dir * wipeState.cover * 3.5).toFixed(3);
                const sc = (1.03 + wipeState.cover * 0.025).toFixed(4);
                transform = `translate3d(calc(var(--px, 0px) + ${driftX}%), var(--py, 0px), 0) scale(${sc})`;
                zIndex = 2;
              } else if (isIncoming && wipeState) {
                const driftX = (wipeState.dir * (1 - wipeState.inProgress) * 4.0).toFixed(3);
                const sc = (1.03 + (1 - wipeState.inProgress) * 0.045).toFixed(4);
                transform = `translate3d(calc(var(--px, 0px) + ${driftX}%), var(--py, 0px), 0) scale(${sc})`;
                zIndex = 1;
              } else if (isCurrentResting) {
                zIndex = 2;
              }

              return (
                <div
                  key={slide.id}
                  className={`noel-slide${visible ? " is-visible" : ""}`}
                  style={
                    {
                      zIndex,
                      clipPath,
                      backgroundColor: slide.bg,
                      "--img-pos-desktop": slide.desktopPos,
                      "--img-pos-mobile": slide.mobilePos,
                    } as SceneStyle
                  }
                >
                  <img
                    className="noel-slide-img"
                    src={slide.image}
                    alt={slide.alt}
                    loading={idx === 0 ? "eager" : "lazy"}
                    fetchPriority={idx === 0 ? "high" : "auto"}
                    decoding="async"
                    draggable={false}
                    style={{ transform }}
                  />
                </div>
              );
            })}

            {wipeState && (
              <div
                className="noel-wipe-glint"
                style={{
                  left: `${(wipeState.dir === 1 ? 1 - wipeState.cover : wipeState.cover) * 100}%`,
                  opacity: Math.sin(wipeState.cover * Math.PI) * 0.9,
                }}
              />
            )}

            <div className="noel-scrim" />
            <div className="noel-ghost-word">Noël</div>
          </div>

          <LightSnowCanvas paused={paused} leaving={phase === "leaving"} />
          <div className="noel-grain" aria-hidden="true" />
          <SunlitGarland />
          <div className="noel-atelier-frame" aria-hidden="true">
            <StarCorner className="noel-corner noel-corner--tl" />
            <StarCorner className="noel-corner noel-corner--tr" />
            <StarCorner className="noel-corner noel-corner--bl" />
            <StarCorner className="noel-corner noel-corner--br" />
          </div>

          {/* Clean Header (also hosts compact music control on mobile) */}
          <header className="welcome-header">
            <Brand />
            <div className="noel-header-actions">
              <WelcomeSound active={phase === "welcome"} className="noel-sound-top" />
              <a className="welcome-admin noel-frost" href="/admin">
                <span>Quản lý</span>
                <ArrowUpRight size={14} strokeWidth={1.7} />
              </a>
            </div>
          </header>

          {/* Editorial Hero — Left-anchored on desktop, spacious centered flow on mobile */}
          <main className="welcome-main">
            <div className="noel-hero-copy">
              <span className="noel-badge noel-frost">
                <i className="noel-badge-dot" aria-hidden="true" />
                <span>NOEL 2026</span>
              </span>

              <h1 className="noel-headline">
                <span className="noel-headline-line">
                  <span className="noel-headline-top">Một ly ngon.</span>
                </span>
                <span className="noel-headline-line">
                  <em className="noel-headline-accent">Mùa lễ thật ấm.</em>
                </span>
              </h1>

              <div className="noel-cta-wrap">
                <button
                  ref={enterButtonRef}
                  className="noel-cta"
                  onClick={enter}
                  disabled={phase !== "welcome"}
                >
                  <span className="noel-cta-label">
                    <span className="noel-cta-roll">
                      <span>Đặt nước ngay</span>
                      <span aria-hidden="true">Đặt nước ngay</span>
                    </span>
                  </span>
                  <span className="noel-cta-chip" aria-hidden="true">
                    <ArrowRight size={18} strokeWidth={1.9} />
                  </span>
                </button>
              </div>
            </div>

            {/* Gliding-pill Drink Switcher: Nước trái cây · Trà sữa · Cà phê */}
            <div className="noel-switcher-row">
              <div className="noel-switcher noel-frost" role="region" aria-label="Các món chính mùa Noel">
                <div ref={tabsRef} className="noel-tabs" role="tablist" aria-label="Chọn thức uống">
                  <span
                    className={`noel-tab-glider${pillRect.ready ? " is-ready" : ""}`}
                    aria-hidden="true"
                    style={{
                      transform: `translate3d(${pillRect.left}px, 0, 0)`,
                      width: `${pillRect.width}px`,
                    }}
                  />
                  {SLIDES.map((slide, idx) => {
                    const selected = shownTabIndex === idx;
                    return (
                      <button
                        key={slide.id}
                        ref={(el) => {
                          tabButtonRefs.current[idx] = el;
                        }}
                        role="tab"
                        aria-selected={selected}
                        className={`noel-tab${selected ? " is-active" : ""}`}
                        onClick={() => goToSlide(idx, idx > activeIndexRef.current ? 1 : -1, true)}
                      >
                        {slide.label}
                      </button>
                    );
                  })}
                </div>
                <div className="noel-arrows">
                  <button
                    className="noel-arrow"
                    aria-label="Món trước"
                    onClick={() => goToSlide(activeIndexRef.current - 1, -1, true)}
                  >
                    <ChevronLeft size={16} strokeWidth={1.8} />
                  </button>
                  <button
                    className="noel-arrow"
                    aria-label="Món tiếp theo"
                    onClick={() => goToSlide(activeIndexRef.current + 1, 1, true)}
                  >
                    <ChevronRight size={16} strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            </div>
          </main>

          {/* Quiet Footer */}
          <footer className="welcome-footer">
            <span className="noel-footer-mark">MERRY CHRISTMAS</span>
            <a className="noel-footer-admin" href="/admin">
              <span>Quản lý</span>
              <ArrowUpRight size={13} strokeWidth={1.7} />
            </a>
            <div className="welcome-settings">
              <FestiveMotionButton className="noel-motion-pill" />
            </div>
          </footer>
        </div>
      )}

      {phase === "leaving" && <div className="welcome-transition-wash" aria-hidden="true" />}

      {(prepared || phase !== "welcome") && (
        <div
          ref={menuRef}
          className={`welcome-order${phase === "welcome" ? " is-waiting" : phase === "leaving" ? " is-entering" : ""}`}
          inert={phase !== "menu"}
          aria-hidden={phase !== "menu" ? true : undefined}
        >
          <Club initialView="menu" />
        </div>
      )}
    </div>
  );
}
