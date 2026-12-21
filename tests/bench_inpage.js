// In-page scroll benchmark for the showroom film. Open http://localhost:3000/?trace
// (the canvas player reports each frame it draws only with ?trace) and paste this
// into the console, or run it through a browser automation tool.
// It sends wheel events the way a trackpad and a mouse wheel do, then reports how
// the frame on screen follows the scroll. Returns a promise of the results.
//
//   updates_per_s   distinct footage frames shown per second while moving
//   gap p50/p95     ms between frame changes while moving
//   lag p50/p95     ms the frame on screen trails the scroll position
//   input_lag p50   ms the scroll position trails the wheel input (smooth scrolling)
//   wheel_to_*_ms   when half the gesture's distance was reached: wheel -> scroll, wheel -> footage
//   settle          ms from the last wheel event until the exact final frame shows
//   raf p95         ms between animation frames
//
// Set window.__bmBenchPointer = true first to sweep a fast synthetic mouse path
// (two pointermove events per frame, about 2,500 px/s) during every gesture, to
// load the page's cursor effect at the same time as the film.
(async () => {
  const FPS = 24,
    DUR = 50;
  const el = document.getElementById("experience");
  const geom = () => ({ top: el.getBoundingClientRect().top + scrollY, range: el.offsetHeight - innerHeight });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (xs, p) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))] : null);
  const g0 = geom();
  // park inside the cable chapter
  scrollTo(0, g0.top + g0.range * (window.__bmTimeline ? window.__bmTimeline.progressAt(8) : 8 / DUR));
  await wait(1800);
  const g = geom();
  const rows = [],
    frames = [];
  let wheelSum = 0;
  const wheelLog = [];
  const v = el.querySelector("video");
  let stop = false;
  if (v && v.requestVideoFrameCallback && el.dataset.engine !== "canvas") {
    const cb = (now, m) => {
      frames.push([m.expectedDisplayTime || now, m.mediaTime]);
      if (!stop) v.requestVideoFrameCallback(cb);
    };
    v.requestVideoFrameCallback(cb);
  }
  let lastPres = null;
  const loop = (now) => {
    const p = Math.min(1, Math.max(0, (scrollY - g.top) / g.range));
    const pres = window.__bmPresented;
    if (pres && pres !== lastPres) {
      frames.push([pres[0], pres[1]]);
      lastPres = pres;
    }
    const tl = window.__bmTimeline;
    rows.push([now, tl ? tl.timeAt(p) : p * DUR, scrollY, wheelSum]);
    if (!stop) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  const presentedAt = (t) => {
    let m = null;
    for (const [ft, mt] of frames) {
      if (ft <= t) m = mt;
      else break;
    }
    return m;
  };
  const wheel = (dy) => {
    wheelSum += dy;
    wheelLog.push([performance.now(), wheelSum]);
    window.dispatchEvent(
      new WheelEvent("wheel", { deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true, clientX: innerWidth / 2, clientY: innerHeight / 2 }),
    );
  };

  const POINTER = window.__bmBenchPointer === true;
  let sweeping = false;
  const mover = () => {
    if (!sweeping) return;
    const s = performance.now() / 1000;
    for (let k = 0; k < 2; k++) {
      const a = s * 5.2 + k * 0.035;
      const x = innerWidth / 2 + Math.cos(a) * innerWidth * 0.28 + Math.sin(a * 2.3) * 60;
      const y = innerHeight / 2 + Math.sin(a * 1.3) * innerHeight * 0.25;
      document.body.dispatchEvent(
        new PointerEvent("pointermove", { bubbles: true, clientX: x, clientY: y, pointerType: "mouse", pointerId: 1, isPrimary: true }),
      );
    }
    requestAnimationFrame(mover);
  };

  const results = {};
  async function gesture(name, steps) {
    await wait(1400);
    if (POINTER) {
      sweeping = true;
      requestAnimationFrame(mover);
    }
    const t0 = performance.now();
    const startScroll = scrollY,
      startWheel = wheelSum;
    for (const [dy, ms] of steps) {
      wheel(dy);
      await wait(ms);
    }
    const tLast = performance.now();
    await wait(1800);
    sweeping = false;
    const t1 = performance.now();
    frames.sort((a, b) => a[0] - b[0]);
    const seg = rows.filter((r) => r[0] >= t0 && r[0] <= t1);
    const moving = seg.filter((r) => r[0] <= tLast + 300);
    const fr = frames.filter((f) => f[0] >= t0 && f[0] <= tLast + 300);
    const changes = [];
    for (let i = 1; i < fr.length; i++) if (Math.abs(fr[i][1] - fr[i - 1][1]) > 1e-4) changes.push(fr[i][0]);
    const gaps = changes.slice(1).map((c, i) => c - changes[i]);
    const lags = [],
      inLags = [];
    // wheel deltas may be scaled by the scroller: estimate the factor from where the gesture ends
    const lastRow = rows.filter((r) => r[0] <= performance.now()).pop();
    const factorGuess = Math.abs(lastRow[2] - startScroll) / Math.max(1, Math.abs(wheelSum - startWheel)) || 1;
    for (const [t, target, sy] of moving) {
      const m = presentedAt(t);
      if (m !== null) {
        if (Math.abs(target - m) <= 0.5 / FPS) lags.push(0);
        else {
          let back = t - t0;
          for (let j = seg.length - 1; j >= 0; j--) {
            const [t2, tg2] = seg[j];
            if (t2 > t) continue;
            if ((tg2 - m) * (target - m) <= 0 || Math.abs(tg2 - m) < 0.5 / FPS) {
              back = t - t2;
              break;
            }
          }
          lags.push(back);
        }
      }
      // input lag: how long ago the wheel total equalled the distance scrolled so far
      const scrolled = (sy - startScroll) * Math.sign(steps[0][0]);
      let back2 = null;
      for (let j = wheelLog.length - 1; j >= 0; j--) {
        const [tw, sum] = wheelLog[j];
        if (tw > t) continue;
        if (Math.abs(sum - startWheel) * factorGuess <= scrolled + 1) {
          back2 = t - tw;
          break;
        }
      }
      if (back2 !== null && scrolled > 2) inLags.push(back2);
    }
    const factor = Math.abs(seg[seg.length - 1][2] - startScroll) / Math.max(1, Math.abs(wheelSum - startWheel));
    const finalT = seg[seg.length - 1][1];
    let settle = null;
    for (const [t, target] of seg) {
      if (t < tLast) continue;
      const m = presentedAt(t);
      if (m !== null && Math.abs(m - finalT) <= 0.75 / FPS && Math.abs(target - finalT) < 0.5 / FPS) {
        settle = t - tLast;
        break;
      }
    }
    // end-to-end delay, independent of any wheel multiplier: when did the wheel, the
    // scroll position and the footage each cover half of the gesture's distance?
    const halfTime = (series, start, end) => {
      if (end === start) return null;
      for (const [t, v] of series) if ((v - start) / (end - start) >= 0.5) return t;
      return null;
    };
    const wHalf = halfTime(
      wheelLog.filter((w) => w[0] >= t0),
      startWheel,
      wheelSum,
    );
    const sHalf = halfTime(
      seg.map((r) => [r[0], r[2]]),
      startScroll,
      seg[seg.length - 1][2],
    );
    const fSeries = frames.filter((f) => f[0] >= t0 && f[0] <= t1);
    const fStart = presentedAt(t0) ?? (fSeries[0] && fSeries[0][1]);
    const fHalf = fSeries.length ? halfTime(fSeries, fStart, finalT) : null;
    const rafs = seg.slice(1).map((r, i) => r[0] - seg[i][0]);
    const span = (Math.min(tLast + 300, t1) - t0) / 1000;
    results[name] = {
      updates_per_s: +(changes.length / span).toFixed(1),
      gap_p50: q(gaps, 0.5) && +q(gaps, 0.5).toFixed(1),
      gap_p95: q(gaps, 0.95) && +q(gaps, 0.95).toFixed(1),
      lag_p50: q(lags, 0.5) && Math.round(q(lags, 0.5)),
      lag_p95: q(lags, 0.95) && Math.round(q(lags, 0.95)),
      input_lag_p50: q(inLags, 0.5) && Math.round(q(inLags, 0.5)),
      wheel_factor: +factor.toFixed(2),
      wheel_to_scroll_ms: wHalf && sHalf ? Math.round(sHalf - wHalf) : null,
      wheel_to_footage_ms: wHalf && fHalf ? Math.round(fHalf - wHalf) : null,
      settle: settle && Math.round(settle),
      raf_p50: q(rafs, 0.5) && +q(rafs, 0.5).toFixed(1),
      raf_p95: q(rafs, 0.95) && +q(rafs, 0.95).toFixed(1),
    };
  }
  const rep = (n, s) => Array.from({ length: n }, () => s);
  await gesture("trackpad_down", rep(90, [24, 16]));
  await gesture("trackpad_up", rep(90, [-24, 16]));
  await gesture("wheel_down", rep(12, [100, 110]));
  await gesture("wheel_up", rep(12, [-100, 110]));
  await gesture("fling_down", rep(25, [140, 16]));
  await gesture("fling_up", rep(25, [-140, 16]));
  stop = true;
  return {
    viewport: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
    mode: el.dataset.mode,
    engine: el.dataset.engine || "video",
    pointer: POINTER,
    cursor: window.__bmCursorStats ? window.__bmCursorStats() : null,
    results,
  };
})();
