// How often to draw, and at what resolution: the two things that decide how warm a laptop gets.
// Drawing at the display's full rate all the time is what heats a fanless machine, and most of those frames show
// nothing new. So:
//   60 a second   while the player is doing something: pointer, wheel, keys, or the camera still moving
//   30            while the city runs and nobody touches it
//   20            while it is paused (water, clouds and fog still drift)
//   15            while another window has the focus
// Used by main.js frame(): due(now, state) says whether this animation frame should be drawn; shadows(state) says
// whether the sun's shadow map needs drawing again; auto(...) is Automatic graphics, one step down when frames come
// late and back up once there has been room for a while.
export const RATE = { active: 60, idle: 30, paused: 20, away: 15 };
const HOLD = 1200;   // ms at full rate after the last input

export function makePace(win = window, doc = document) {
  let until = 0, last = -1e9, tick = 0, glide = false;
  const poke = () => { until = performance.now() + HOLD; };
  for (const e of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'touchmove', 'resize', 'focus']) win.addEventListener(e, poke, { passive: true, capture: true });
  const cam = { x: 0, z: 0, d: 0, y: 0, p: 0 };
  const P = {
    fps: RATE.active, full: false,   // full: always 60 (the Frame rate setting, and while a video is being made)
    // has the camera moved since the last frame? less than a pixel doesn't count
    moved(r) {
      const e = r.dist * 0.0004, m = Math.abs(r.target.x - cam.x) + Math.abs(r.target.z - cam.z) + Math.abs(r.dist - cam.d) > e || Math.abs(r.yaw - cam.y) + Math.abs(r.pitch - cam.p) > 0.0004;
      cam.x = r.target.x; cam.z = r.target.z; cam.d = r.dist; cam.y = r.yaw; cam.p = r.pitch; return m;
    },
    // moving: the camera is; paused: the city is
    want(now, moving, paused) { return P.full || moving || now < until ? RATE.active : !doc.hasFocus() ? RATE.away : paused ? RATE.paused : RATE.idle; },
    // Whole display refreshes only: a 75 Hz screen gets 75 and a 144 Hz one 72, because hitting 60 exactly there would mean
    // uneven gaps between frames, which shows as a stutter when the camera moves.
    due(now, moving, paused) {
      glide = glide || moving; P.fps = P.want(now, glide, paused);   // remembered until a frame is drawn: on a 120 Hz screen every other refresh is skipped, and the camera only moves in drawn frames
      if (now >= last && now - last < 1000 / P.fps - 4) return false;   // 4 ms of slack: display ticks never land exactly
      last = now; glide = false; return true;
    },
    // The shadow map keeps its own matrix, so an older one is still right for everything that stands still. Drawn every
    // second frame, only cars and people can lag, by a sixtieth of a second; from far off nobody can see those at all.
    shadows(dist) { const n = P.fps >= 60 ? 2 : 1; return tick++ % (dist > 1800 ? n * 3 : n) === 0; },
  };
  return P;
}

// Automatic graphics. steps.down() and steps.up() change one notch and return false when there is none left.
export function makeAuto(steps) {
  let n = 0, t = 0, late = 0, good = 0, wait = 0, hold = 30;
  return {
    reset() { n = t = late = good = wait = 0; hold = 30; },
    // dt: seconds since the last drawn frame; fps: the rate asked for. Judged once a second.
    frame(dt, fps) {
      n++; t += dt; if (t < 1) return; const got = n / t; n = 0; t = 0; if (wait > 0) wait--;
      if (got < fps * 0.72) { good = 0; if (++late >= 3) { late = 0; if (steps.down()) { wait = hold; hold = Math.min(480, hold * 2); } } }   // each step down waits longer before trying to climb back, so it settles
      else { late = Math.max(0, late - 1); if (got > fps * 0.93 && wait === 0 && fps >= RATE.active) { if (++good >= 8) { good = 0; steps.up(); } } }
    },
  };
}
