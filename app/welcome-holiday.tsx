"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Music, SkipForward, Volume2, VolumeX } from "lucide-react";

type NoelTrack = {
  id: string;
  title: string;
  src: string;
};

const NOEL_PLAYLIST: readonly NoelTrack[] = [
  { id: "jingle-bells", title: "Jingle Bells", src: "/noel-jingle-bells.mp3" },
  { id: "deck-the-halls", title: "Deck the Halls", src: "/noel-deck-the-halls.mp3" },
  { id: "jingle-cafe", title: "Jingle Bells Café", src: "/noel-jingle-calm.mp3" },
];

export function SantaFlyby({ paused }: { paused: boolean }) {
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth) setReady(true);
  }, []);
  if (finished) return null;
  return (
    <div
      className={`santa-flight${ready ? " is-ready" : ""}`}
      aria-hidden="true"
      style={{ animationPlayState: paused ? "paused" : "running" }}
      onAnimationEnd={(event) => {
        if (event.animationName === "santa-crossing") setFinished(true);
      }}
    >
      <div className="santa-sparkle-trail">
        <i /><i /><i /><i /><i />
      </div>
      <img
        ref={image}
        src="/santa-run-v2.webp"
        width={1536}
        height={1024}
        alt=""
        draggable={false}
        decoding="async"
        onLoad={() => setReady(true)}
        onError={() => setFinished(true)}
      />
    </div>
  );
}

export function WelcomeSound({ active, className = "" }: { active: boolean; className?: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const currentActive = useRef(active);
  const playSeq = useRef(0);
  const loadedSrc = useRef("");
  currentActive.current = active;

  const [trackIndex, setTrackIndex] = useState(0);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const track = NOEL_PLAYLIST[trackIndex];

  useEffect(() => {
    const player = audio.current;
    if (player) player.volume = 0.34;
    return () => {
      playSeq.current += 1;
      player?.pause();
    };
  }, []);

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    if (!active) {
      playSeq.current += 1;
      player.pause();
      player.currentTime = 0;
      setEnabled(false);
      setLoading(false);
    }
    const visibility = () => {
      if (document.hidden || !active) {
        player.pause();
      } else if (enabled) {
        void player.play().catch(() => {
          setEnabled(false);
          setFailed(true);
        });
      }
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [active, enabled]);

  async function startTrack(targetIdx: number) {
    const player = audio.current;
    if (!player || !currentActive.current) return;
    const seq = ++playSeq.current;
    const target = NOEL_PLAYLIST[targetIdx];

    setTrackIndex(targetIdx);
    setFailed(false);
    setLoading(true);

    try {
      if (loadedSrc.current !== target.src) {
        player.pause();
        player.src = target.src;
        loadedSrc.current = target.src;
        player.currentTime = 0;
      }
      await player.play();
      if (seq !== playSeq.current) return;
      if (currentActive.current && !document.hidden) {
        setEnabled(true);
      } else {
        player.pause();
      }
    } catch (err) {
      if (seq !== playSeq.current) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (currentActive.current) {
        setEnabled(false);
        setFailed(true);
      }
    } finally {
      if (seq === playSeq.current) setLoading(false);
    }
  }

  async function toggle() {
    const player = audio.current;
    if (!player || !active || loading) return;
    if (enabled) {
      playSeq.current += 1;
      player.pause();
      setEnabled(false);
      return;
    }
    await startTrack(trackIndex);
  }

  async function nextTrack() {
    if (!active) return;
    const next = (trackIndex + 1) % NOEL_PLAYLIST.length;
    await startTrack(next);
  }

  return (
    <div className={`welcome-sound ${className}`}>
      <audio
        ref={audio}
        preload="none"
        onEnded={() => {
          if (enabled && currentActive.current) void nextTrack();
        }}
        onError={() => {
          if (!loadedSrc.current) return;
          setFailed(true);
          setEnabled(false);
          setLoading(false);
        }}
      />
      <div className="noel-music-group">
        <button
          type="button"
          className={`noel-music-btn${enabled ? " is-playing" : ""}`}
          aria-pressed={enabled}
          aria-busy={loading}
          disabled={loading}
          onClick={toggle}
          aria-label={loading ? "Đang tải nhạc Noel" : enabled ? `Tắt nhạc: ${track.title}` : "Bật nhạc Noel"}
        >
          {loading ? (
            <LoaderCircle className="spin" size={14} />
          ) : enabled ? (
            <span className="noel-eq" aria-hidden="true">
              <i /><i /><i />
            </span>
          ) : (
            <Music size={14} strokeWidth={1.8} />
          )}
          <span className="noel-music-title">{loading ? "Đang tải…" : enabled ? track.title : "Nhạc Noel"}</span>
          {!loading &&
            (enabled ? (
              <Volume2 size={13} strokeWidth={1.7} className="noel-music-active-icon" />
            ) : (
              <VolumeX size={13} strokeWidth={1.7} className="noel-music-muted-icon" />
            ))}
        </button>

        {enabled && (
          <button
            type="button"
            className="noel-music-next"
            onClick={nextTrack}
            disabled={loading}
            aria-label="Đổi bài nhạc Noel tiếp theo"
            title="Đổi bài nhạc Noel"
          >
            <SkipForward size={13} strokeWidth={1.8} />
          </button>
        )}
      </div>

      {failed && (
        <span className="welcome-audio-error" role="status">
          Chưa phát được nhạc, bạn thử lại nha.
        </span>
      )}
    </div>
  );
}
