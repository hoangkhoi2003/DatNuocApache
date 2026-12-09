type Controls = { paused: boolean; leaving: boolean; reduced: boolean };
export type DrinkSceneHandle = { update: (controls: Controls) => void; dispose: () => void };

// Keep the photographic surfaces intact; restrained perspective adds depth without stretching them around a cylinder.
export function createDrinkScene(host: HTMLElement, initial: Controls): DrinkSceneHandle {
  const cups = Array.from(host.querySelectorAll<HTMLElement>("[data-drink]"));
  const rotations = cups.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 }));
  const drag = cups.map(() => ({ x: 0, y: 0 }));
  let controls = initial, frame = 0, previous = 0, time = 0, width = host.clientWidth;
  let disposed = false, visible = true, dirty = true, selected = 1;
  let pointerId: number | null = null, lastX = 0, lastY = 0, exitStart: number | null = null;
  const pointer = { x: 0, y: 0 };
  const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
  const reset = () => { pointer.x = pointer.y = 0; drag.forEach(value => { value.x = value.y = 0; }); dirty = true; };
  const resize = new ResizeObserver(() => { width = host.clientWidth; dirty = true; }); resize.observe(host);
  const intersection = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; dirty = true; }); intersection.observe(host);
  const move = (event: PointerEvent) => {
    if (controls.paused || controls.reduced || controls.leaving) return;
    const rect = host.getBoundingClientRect();
    if (event.pointerId === pointerId) {
      drag[selected].y = clamp(drag[selected].y + (event.clientX - lastX) * .12, 10);
      drag[selected].x = clamp(drag[selected].x - (event.clientY - lastY) * .08, 6);
      lastX = event.clientX; lastY = event.clientY;
    } else if (event.pointerType === "mouse") {
      pointer.x = clamp((event.clientX - rect.left) / rect.width * 2 - 1, 1);
      pointer.y = clamp((event.clientY - rect.top) / rect.height * 2 - 1, 1);
    }
    dirty = true;
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || controls.paused || controls.reduced || controls.leaving) return;
    const cup = (event.target as Element).closest<HTMLElement>("[data-drink]");
    if (!cup) return;
    selected = Number(cup.dataset.drink); pointerId = event.pointerId;
    lastX = event.clientX; lastY = event.clientY;
    host.setPointerCapture(event.pointerId); host.focus({ preventScroll: true }); host.classList.add("is-dragging");
  };
  const up = () => { pointerId = null; host.classList.remove("is-dragging"); reset(); };
  const keyboard = (event: KeyboardEvent) => {
    if (controls.leaving) return;
    if (["1", "2", "3"].includes(event.key)) selected = Number(event.key) - 1;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); drag[selected].y = event.key === "ArrowLeft" ? -8 : 8; dirty = true; }
    if (event.key === "Home") { event.preventDefault(); reset(); }
  };
  const visibility = () => { reset(); previous = 0; };
  document.addEventListener("visibilitychange", visibility);
  host.addEventListener("pointermove", move); host.addEventListener("pointerdown", down);
  host.addEventListener("pointerup", up); host.addEventListener("pointercancel", up); host.addEventListener("lostpointercapture", up);
  host.addEventListener("pointerleave", reset); host.addEventListener("blur", reset); host.addEventListener("keydown", keyboard);

  const draw = (now: number) => {
    if (disposed) return;
    frame = requestAnimationFrame(draw);
    const delta = previous ? Math.min((now - previous) / 1000, .032) : .016; previous = now;
    if (!visible || document.hidden) return;
    if ((controls.paused || controls.reduced) && !dirty && !controls.leaving) return;
    const still = controls.paused || controls.reduced;
    if (!still) time += delta;
    if (controls.leaving && exitStart === null) exitStart = now;
    const exit = exitStart === null ? 0 : Math.min((now - exitStart) / 900, 1) ** 3;
    const spread = Math.max(90, Math.min(width * .16, 215));
    let moving = false;
    cups.forEach((cup, i) => {
      const r = rotations[i], front = i === 1;
      const tx = still ? 0 : -pointer.y * 3 + drag[i].x;
      const ty = still ? 0 : pointer.x * (front ? 5 : 7) + drag[i].y;
      if (still) { r.x = tx; r.y = ty; r.vx = r.vy = 0; }
      else {
        r.vx += ((tx - r.x) * 105 - r.vx * 17) * delta;
        r.vy += ((ty - r.y) * 105 - r.vy * 17) * delta;
        r.x += r.vx * delta; r.y += r.vy * delta;
      }
      if (pointerId === null) { drag[i].x *= Math.exp(-4 * delta); drag[i].y *= Math.exp(-4 * delta); }
      moving ||= Math.abs(tx - r.x) + Math.abs(ty - r.y) > .01;
      const bob = Math.sin(time * .75 + i * 1.9) * (front ? 6 : 9);
      const x = (i - 1) * spread * (1 + exit * .35) + pointer.x * (front ? 4 : 9);
      const y = (front ? 15 : -19) + bob - exit * 35;
      const z = (front ? 65 : -35) + exit * (front ? 250 : 70);
      const roll = front ? 3 : i === 0 ? -10 : 10;
      cup.style.transform = `translate3d(calc(-50% + ${x}px),calc(-50% + ${y}px),${z}px) rotateX(${r.x}deg) rotateY(${r.y}deg) rotateZ(${roll}deg) scale(${front ? 1 : .88})`;
    });
    dirty = moving;
  };
  frame = requestAnimationFrame(draw);
  return {
    update(next) { controls = next; if (next.paused || next.reduced) reset(); dirty = true; },
    dispose() {
      disposed = true; cancelAnimationFrame(frame); resize.disconnect(); intersection.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      host.removeEventListener("pointermove", move); host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointerup", up); host.removeEventListener("pointercancel", up); host.removeEventListener("lostpointercapture", up);
      host.removeEventListener("pointerleave", reset); host.removeEventListener("blur", reset); host.removeEventListener("keydown", keyboard);
    },
  };
}
