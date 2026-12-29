// blood-game-host.js - thin browser host for games built with blood-game-kit.
//
// The game itself (rules, physics, drawing) is Blood compiled to WebAssembly.
// This file only: loads the .wasm, keeps the fixed 60 Hz game loop, turns
// keyboard and touch input into the kit's input bits, copies the RGBA
// framebuffer onto a <canvas>, and plays a short beep for each sound event bit.
//
// The wasm module must export:
//   game_state_bytes(), game_fb_bytes(), game_width(), game_height()
//   game_init(state_ptr, state_len)
//   game_tick(state_ptr, state_len, input_bits) -> sound event bits
//   game_draw(state_ptr, state_len, fb_ptr, fb_len)
// plus the Blood runtime exports `memory` and `blood_alloc`.
//
// Usage:
//   BloodGameHost.start({ wasm: "game.wasm", canvas: "#screen", sounds: { 1: [880, 0.06] } })

export const INPUT = {
  LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8, A: 16, B: 32, START: 64, SELECT: 128,
};

// Default keyboard layout (KeyboardEvent.code -> input bit).
export const DEFAULT_KEYS = {
  ArrowLeft: INPUT.LEFT, KeyA: INPUT.LEFT,
  ArrowRight: INPUT.RIGHT, KeyD: INPUT.RIGHT,
  ArrowUp: INPUT.UP, KeyW: INPUT.UP,
  ArrowDown: INPUT.DOWN, KeyS: INPUT.DOWN,
  Space: INPUT.A, KeyJ: INPUT.A,
  KeyK: INPUT.B,
  Enter: INPUT.START,
  ShiftLeft: INPUT.SELECT, ShiftRight: INPUT.SELECT,
};

const STEP_MS = 1000 / 60;

export async function start(options) {
  const opts = options || {};
  const canvas = typeof opts.canvas === "string" || !opts.canvas
    ? document.querySelector(opts.canvas || "canvas")
    : opts.canvas;
  if (!canvas) throw new Error("blood-game-host: canvas not found");
  const ctx = canvas.getContext("2d");
  const keys = Object.assign({}, DEFAULT_KEYS, opts.keys || {});
  const sounds = opts.sounds || {};
  const status = opts.status ? document.querySelector(opts.status) : null;

  const held = new Set();
  let touchBits = 0;
  let latched = 0; // presses shorter than one tick still count
  let muted = false;
  let audio = null;

  function inputBits() {
    let bits = touchBits | latched;
    latched = 0;
    for (const code of held) bits |= keys[code] || 0;
    return bits >>> 0;
  }

  function beep(freq, dur, type) {
    if (muted) return;
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = type || "square";
      o.frequency.value = freq;
      g.gain.value = 0.04;
      o.connect(g);
      g.connect(audio.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      o.stop(audio.currentTime + dur);
    } catch (e) { /* audio is optional */ }
  }

  function playEvents(ev) {
    for (const bit of Object.keys(sounds)) {
      if (ev & Number(bit)) {
        const s = sounds[bit];
        beep(s[0], s[1], s[2]);
      }
    }
  }

  const resp = await fetch(opts.wasm || "game.wasm");
  if (!resp.ok) throw new Error("blood-game-host: " + (opts.wasm || "game.wasm") + " HTTP " + resp.status);
  const { instance } = await WebAssembly.instantiate(await resp.arrayBuffer(), {});
  const e = instance.exports;
  if (e.__wasm_call_ctors) e.__wasm_call_ctors();
  for (const name of ["game_state_bytes", "game_fb_bytes", "game_width", "game_height", "game_init", "game_tick", "game_draw", "blood_alloc"]) {
    if (typeof e[name] !== "function") throw new Error("blood-game-host: wasm is missing export " + name);
  }

  const stateBytes = e.game_state_bytes();
  const fbBytes = e.game_fb_bytes();
  const w = e.game_width();
  const h = e.game_height();
  canvas.width = w;
  canvas.height = h;
  const sp = e.blood_alloc(stateBytes, 4) >>> 0;
  const fp = e.blood_alloc(fbBytes, 4) >>> 0;
  if (!sp || !fp) throw new Error("blood-game-host: wasm allocation failed");
  e.game_init(sp, stateBytes);

  const image = ctx.createImageData(w, h);
  let last = performance.now();
  let acc = 0;
  let frames = 0;
  let fpsMark = performance.now();
  let paused = false;

  function frame(now) {
    acc += Math.min(100, now - last);
    last = now;
    const bits = inputBits();
    if (!paused) {
      while (acc >= STEP_MS) {
        const ev = e.game_tick(sp, stateBytes, bits) >>> 0;
        if (ev) playEvents(ev);
        acc -= STEP_MS;
      }
    } else {
      acc = 0;
    }
    e.game_draw(sp, stateBytes, fp, fbBytes);
    image.data.set(new Uint8Array(e.memory.buffer, fp, fbBytes));
    ctx.putImageData(image, 0, 0);
    frames++;
    if (status && now - fpsMark >= 1000) {
      status.textContent = "Blood engine · " + frames + " fps";
      frames = 0;
      fpsMark = now;
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", (ev) => {
    if (keys[ev.code]) {
      ev.preventDefault();
      if (!held.has(ev.code)) latched |= keys[ev.code];
    }
    held.add(ev.code);
    if (audio && audio.state === "suspended") audio.resume();
  });
  window.addEventListener("keyup", (ev) => held.delete(ev.code));
  window.addEventListener("blur", () => held.clear());

  // Touch buttons: <button data-bit="1">. Bits match INPUT above.
  const touchRoot = opts.touch ? document.querySelector(opts.touch) : document;
  if (touchRoot) {
    for (const btn of touchRoot.querySelectorAll("[data-bit]")) {
      const bit = Number(btn.dataset.bit);
      const on = (ev) => {
        ev.preventDefault();
        touchBits |= bit;
        latched |= bit;
        if (audio && audio.state === "suspended") audio.resume();
        try { btn.setPointerCapture?.(ev.pointerId); } catch (err) { /* ignore */ }
      };
      const off = (ev) => { ev.preventDefault(); touchBits &= ~bit; };
      btn.addEventListener("pointerdown", on);
      btn.addEventListener("pointerup", off);
      btn.addEventListener("pointercancel", off);
      btn.addEventListener("pointerleave", off);
    }
  }

  if (opts.mute) {
    const btn = document.querySelector(opts.mute);
    if (btn) btn.addEventListener("click", (ev) => {
      muted = !muted;
      ev.currentTarget.textContent = muted ? "Sound: off" : "Sound: on";
    });
  }

  if (status) status.textContent = "Blood engine ready";
  requestAnimationFrame(frame);

  const api = {
    exports: e,
    statePtr: sp,
    fbPtr: fp,
    width: w,
    height: h,
    slot: (n) => (e.game_get ? e.game_get(sp, stateBytes, n) >>> 0 : 0),
    pause: () => { paused = true; },
    resume: () => { paused = false; last = performance.now(); },
    setMuted: (m) => { muted = !!m; },
  };
  window.__bloodGame = api;
  return api;
}

export default { start, INPUT, DEFAULT_KEYS };
