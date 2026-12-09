"use client";

import { createContext, useContext, useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { Pause, Play, Snowflake } from "lucide-react";
import "./christmas-atelier.css";

const MotionContext = createContext({ paused: false, toggle: () => {} });
export const useFestiveMotion = () => useContext(MotionContext);

export function FestiveProvider({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    try { setPaused(sessionStorage.getItem("vr-christmas-paused") === "true"); } catch {}
  }, []);
  function toggle() {
    setPaused(value => {
      try { sessionStorage.setItem("vr-christmas-paused", String(!value)); } catch {}
      return !value;
    });
  }
  return <MotionContext.Provider value={{ paused, toggle }}>
    <div className={`festive-theme${paused ? " festive-paused" : ""}`}>
      {children}
    </div>
  </MotionContext.Provider>;
}

export function ChristmasSnow() {
  return <div className="christmas-snow" aria-hidden="true">
    {Array.from({ length: 28 }, (_, i) => <i key={i} style={{
      "--snow-x": `${(i * 47 + 7) % 100}%`, "--snow-size": `${2 + i % 4}px`,
      "--snow-time": `${17 + i % 11}s`, "--snow-delay": `${-i * 2.7}s`,
      "--snow-drift": `${(i % 2 ? 1 : -1) * (25 + i * 3)}px`,
    } as CSSProperties} />)}
  </div>;
}

export function FestiveMotionButton({ className = "" }: { className?: string }) {
  const { paused, toggle } = useFestiveMotion();
  return <button className={`festive-motion ${className}`} onClick={toggle} aria-pressed={paused}
    aria-label={paused ? "Bật hiệu ứng Noel" : "Tạm dừng hiệu ứng Noel"}>
    {paused ? <Play size={14} /> : <Pause size={14} />}
    <span>{paused ? "Bật hiệu ứng" : "Tạm dừng hiệu ứng"}</span>
  </button>;
}

// Vector greenery stays crisp on phones without loading decorative image files.
export function PineSprig({ className = "" }: { className?: string }) {
  return <svg className={`pine-sprig ${className}`} viewBox="0 0 260 150" fill="none" aria-hidden="true">
    <g strokeLinecap="round">
      {[0, 1, 2].map(branch => <g key={branch} transform={`translate(${branch * 19} ${branch * 9}) rotate(${branch * 19 - 12} 18 105)`}>
        <path d="M15 105Q110 70 222 34" stroke="#79633b" strokeWidth="2" />
        {Array.from({ length: 17 }, (_, i) => {
          const x = 35 + i * 10, y = 98 - i * 3.5, length = 33 - i * .9;
          return <g key={i} stroke={i % 3 === 0 ? "#537d63" : "#2b634d"} strokeWidth="2.2">
            <path d={`M${x} ${y}q-${length * .4} -12 -${length * .2} -${length}`} />
            <path d={`M${x} ${y}q-4 16 -${length * .7} ${length * .8}`} />
          </g>;
        })}
      </g>)}
    </g>
    <g fill="#a83946" stroke="#742330" strokeWidth=".7">
      <circle cx="63" cy="95" r="7" /><circle cx="75" cy="103" r="6" /><circle cx="64" cy="111" r="6" />
    </g>
    <g fill="#f5d594"><circle cx="123" cy="62" r="2.5" /><circle cx="182" cy="44" r="2.5" /><circle cx="104" cy="112" r="2.5" /></g>
  </svg>;
}

export function HolidayGarland() {
  return <div className="holiday-garland" aria-hidden="true"><PineSprig /><PineSprig />
    <svg viewBox="0 0 1200 45" preserveAspectRatio="none" className="fairy-wire">
      <path d="M0 1Q150 60 300 8T600 8T900 8T1200 1" fill="none" stroke="currentColor" strokeWidth=".8" />
      {[60, 140, 220, 380, 460, 540, 660, 740, 820, 980, 1060, 1140].map((x, i) =>
        <circle key={x} cx={x} cy={9 + (i % 3 === 1 ? 19 : 12)} r="2.6" className="fairy-light" style={{ animationDelay: `${-i * .6}s` }} />)}
    </svg>
  </div>;
}

export function HolidayOrnament({ className = "", gold = false }: { className?: string; gold?: boolean }) {
  const id = useId().replace(/:/g, "");
  return <svg className={`holiday-ornament ${className}`} viewBox="0 0 120 220" fill="none" aria-hidden="true">
    <defs><radialGradient id={id + "bauble"} cx=".28" cy=".24" r=".8">
      <stop stopColor={gold ? "#fff0bd" : "#e47a7f"} /><stop offset=".4" stopColor={gold ? "#d1a259" : "#a52b42"} /><stop offset="1" stopColor={gold ? "#8f5d29" : "#500f25"} />
    </radialGradient></defs>
    <path d="M60 0V102" stroke="#c7a66b" strokeWidth="1" /><path d="M54 112v-7a6 6 0 0 1 12 0v7" stroke="#e8ce97" strokeWidth="2" />
    <rect x="49" y="109" width="22" height="12" rx="2" fill="#c5a167" />
    <circle cx="60" cy="161" r="44" fill={`url(#${id}bauble)`} />
    <ellipse cx="43" cy="137" rx="12" ry="7" fill="white" opacity=".13" transform="rotate(-35 43 137)" />
    <path d="M19 161h82M60 118c-28 24-28 61 0 86M60 118c28 24 28 61 0 86" stroke="#ffe5ae" strokeWidth=".7" opacity=".35" />
    <path d="m60 148 3.5 9 9 3.5-9 3.5-3.5 9-3.5-9-9-3.5 9-3.5Z" fill="#f6db9f" />
  </svg>;
}

export function ChristmasRibbon() {
  return <div className="christmas-ribbon"><Snowflake size={14} aria-hidden="true" /><span>Một mùa Giáng sinh, thật nhiều niềm vui.</span><Snowflake size={14} aria-hidden="true" /></div>;
}
