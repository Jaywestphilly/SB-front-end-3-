/**
 * Bloc HoloGlass v3 — Shared Delegated Pointer Controller
 *
 * Single lightweight document-level controller for all HoloGlass buttons
 * (`.sb-hologlass-btn`, `.sb-glass-tile`, `.xeno-cmd-btn`).
 *
 * Drives:
 *  1. Moving specular spotlight & holographic sheen angle (--hg-px/py/angle)
 *  2. 3D perspective tilt toward pointer up to +/-8deg (--hg-rx/ry)
 *     with opposite-shifting internal bloom & drop shadow
 *  3. Press-and-hold magnifier bubble (.sb-hg-magnify after 160ms hold)
 *     with zero delay on quick tap / navigation
 *  4. One-shot laser edge sweep + 120ms alien micro-glitch on activation
 *     (.sb-hg-activating cleared after 400ms, never loops)
 *  5. Full prefers-reduced-motion bypass (no tilt, no magnifier, no sweep/glitch;
 *     simple press scale via .sb-hg-pressed only)
 */

export const HOLOGLASS_SELECTOR = '.sb-hologlass-btn, .sb-glass-tile, .xeno-cmd-btn';
export const HOLOGLASS_MAX_TILT_DEG = 8;
export const HOLOGLASS_HOLD_MS = 160;
export const HOLOGLASS_ACTIVATE_MS = 400;

const HOLOGLASS_CSS_VARS = [
  '--hg-px',
  '--hg-py',
  '--hg-angle',
  '--hg-rx',
  '--hg-ry',
  '--hg-bloom-x',
  '--hg-bloom-y',
  '--hg-shadow-x',
  '--hg-shadow-y',
] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findHoloGlassTarget(target: EventTarget | null): HTMLElement | null {
  if (!target || !(target instanceof Element)) return null;
  const matched = target.closest(HOLOGLASS_SELECTOR);
  return matched instanceof HTMLElement ? matched : null;
}

function resetHoloGlassVars(el: HTMLElement | null): void {
  if (!el) return;
  for (const prop of HOLOGLASS_CSS_VARS) {
    el.style.removeProperty(prop);
  }
}

export function initHoloGlassController(root: Document | HTMLElement = document): () => void {
  let hoveredEl: HTMLElement | null = null;
  let pressedEl: HTMLElement | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let rafId: number | null = null;
  let pendingMove: { el: HTMLElement; clientX: number; clientY: number } | null = null;

  const activateTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
  const activeTimeouts = new Set<ReturnType<typeof setTimeout>>();

  const clearHoldTimer = () => {
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  };

  const clearPressState = () => {
    clearHoldTimer();
    if (pressedEl) {
      pressedEl.classList.remove('sb-hg-pressed', 'sb-hg-magnify');
      pressedEl = null;
    }
  };

  const applyPointerFrame = () => {
    rafId = null;
    const move = pendingMove;
    pendingMove = null;
    if (!move) return;

    const { el, clientX, clientY } = move;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = clamp((clientX - rect.left) / rect.width, 0, 1);
    const ny = clamp((clientY - rect.top) / rect.height, 0, 1);
    const dx = (nx - 0.5) * 2; // -1 (left) .. +1 (right)
    const dy = (ny - 0.5) * 2; // -1 (top) .. +1 (bottom)

    const rx = clamp(-dy * HOLOGLASS_MAX_TILT_DEG, -HOLOGLASS_MAX_TILT_DEG, HOLOGLASS_MAX_TILT_DEG);
    const ry = clamp(dx * HOLOGLASS_MAX_TILT_DEG, -HOLOGLASS_MAX_TILT_DEG, HOLOGLASS_MAX_TILT_DEG);

    // Opposite-shifting bloom and drop shadow reinforce the floating glass slab illusion
    const bloomX = (-dx * 16).toFixed(1);
    const bloomY = (-dy * 10).toFixed(1);
    const shadowX = (-dx * 14).toFixed(1);
    const shadowY = (16 - dy * 8).toFixed(1);
    const sheenAngle = Math.round(132 + dx * 38 - dy * 24);

    el.style.setProperty('--hg-px', `${(nx * 100).toFixed(1)}%`);
    el.style.setProperty('--hg-py', `${(ny * 100).toFixed(1)}%`);
    el.style.setProperty('--hg-angle', `${sheenAngle}deg`);
    el.style.setProperty('--hg-rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--hg-ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--hg-bloom-x', `${bloomX}px`);
    el.style.setProperty('--hg-bloom-y', `${bloomY}px`);
    el.style.setProperty('--hg-shadow-x', `${shadowX}px`);
    el.style.setProperty('--hg-shadow-y', `${shadowY}px`);
  };

  const handlePointerMove = (event: Event) => {
    const pointerEvent = event as PointerEvent;
    if (isReducedMotionPreferred() || pointerEvent.pointerType === 'touch') {
      return;
    }

    const el = findHoloGlassTarget(pointerEvent.target);
    if (el !== hoveredEl) {
      resetHoloGlassVars(hoveredEl);
      hoveredEl = el;
    }
    if (!el) return;

    pendingMove = { el, clientX: pointerEvent.clientX, clientY: pointerEvent.clientY };
    if (rafId === null) {
      rafId = window.requestAnimationFrame(applyPointerFrame);
    }
  };

  const handlePointerOut = (event: Event) => {
    const pointerEvent = event as PointerEvent;
    const el = findHoloGlassTarget(pointerEvent.target);
    if (!el) return;

    const related = pointerEvent.relatedTarget;
    if (related instanceof Node && el.contains(related)) {
      return;
    }

    if (pendingMove?.el === el) {
      pendingMove = null;
    }
    if (hoveredEl === el) {
      hoveredEl = null;
    }
    resetHoloGlassVars(el);
  };

  const handlePointerDown = (event: Event) => {
    const pointerEvent = event as PointerEvent;
    if (pointerEvent.pointerType === 'mouse' && pointerEvent.button !== 0) {
      return;
    }

    const el = findHoloGlassTarget(pointerEvent.target);
    if (!el) return;

    clearPressState();
    pressedEl = el;
    el.classList.add('sb-hg-pressed');

    if (isReducedMotionPreferred()) {
      return;
    }

    holdTimer = setTimeout(() => {
      holdTimer = null;
      if (pressedEl === el) {
        el.classList.remove('sb-hg-pressed');
        el.classList.add('sb-hg-magnify');
      }
    }, HOLOGLASS_HOLD_MS);
  };

  const handlePointerUpOrCancel = () => {
    clearPressState();
  };

  const handleClick = (event: Event) => {
    const el = findHoloGlassTarget(event.target);
    if (!el || isReducedMotionPreferred()) return;

    const prevTimer = activateTimers.get(el);
    if (prevTimer !== undefined) {
      clearTimeout(prevTimer);
      activeTimeouts.delete(prevTimer);
      activateTimers.delete(el);
    }

    const triggerActivation = () => {
      el.classList.add('sb-hg-activating');
      const timer = setTimeout(() => {
        el.classList.remove('sb-hg-activating');
        activateTimers.delete(el);
        activeTimeouts.delete(timer);
      }, HOLOGLASS_ACTIVATE_MS);
      activateTimers.set(el, timer);
      activeTimeouts.add(timer);
    };

    if (el.classList.contains('sb-hg-activating')) {
      el.classList.remove('sb-hg-activating');
      window.requestAnimationFrame(triggerActivation);
    } else {
      triggerActivation();
    }
  };

  root.addEventListener('pointermove', handlePointerMove, { passive: true });
  root.addEventListener('pointerout', handlePointerOut, { passive: true });
  root.addEventListener('pointerdown', handlePointerDown, { passive: true });
  window.addEventListener('pointerup', handlePointerUpOrCancel, { passive: true });
  window.addEventListener('pointercancel', handlePointerUpOrCancel, { passive: true });
  window.addEventListener('blur', handlePointerUpOrCancel);
  root.addEventListener('click', handleClick, { passive: true });

  return () => {
    root.removeEventListener('pointermove', handlePointerMove);
    root.removeEventListener('pointerout', handlePointerOut);
    root.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('pointerup', handlePointerUpOrCancel);
    window.removeEventListener('pointercancel', handlePointerUpOrCancel);
    window.removeEventListener('blur', handlePointerUpOrCancel);
    root.removeEventListener('click', handleClick);

    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    clearPressState();
    resetHoloGlassVars(hoveredEl);
    hoveredEl = null;

    for (const timer of activeTimeouts) {
      clearTimeout(timer);
    }
    activeTimeouts.clear();
  };
}
