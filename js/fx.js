/* ==========================================================
   FX — effets visuels (canvas) + effets sonores synthétisés
   ========================================================== */
(function (root) {
  'use strict';
  const W = 960, H = 540, DPR = 2;
  const canvas = document.getElementById('fx');
  const ctx = canvas.getContext('2d');
  canvas.width = W * DPR; canvas.height = H * DPR;

  const imgs = {};
  const effects = [];
  const parts = [];
  let running = false, last = 0;

  function loadImages(map) {
    return Promise.all(Object.entries(map).map(([k, src]) => new Promise(res => {
      const im = new Image();
      im.onload = () => { imgs[k] = im; res(); };
      im.onerror = () => { console.warn('image manquante', src); res(); };
      im.src = src;
    })));
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const ease = {
    out: t => 1 - Math.pow(1 - t, 3),
    in: t => t * t * t,
    io: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    back: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  };

  function start() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } }

  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      const p = (t - e.t0) / e.dur;
      if (p < 0) continue;
      ctx.save();
      e.draw(ctx, Math.min(1, p), t);
      ctx.restore();
      if (p >= 1) { effects.splice(i, 1); e.res(); }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.t += dt;
      if (q.t >= q.life) { parts.splice(i, 1); continue; }
      q.vy += (q.g || 0) * dt;
      q.vx *= (1 - (q.drag || 0) * dt); q.vy *= (1 - (q.drag || 0) * dt);
      q.x += q.vx * dt; q.y += q.vy * dt;
      const k = q.t / q.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k) * (q.alpha == null ? 1 : q.alpha);
      ctx.globalCompositeOperation = q.blend || 'source-over';
      ctx.fillStyle = q.color;
      const s = q.size * (q.shrink === false ? 1 : (1 - k * 0.7));
      if (q.shape === 'line') {
        ctx.strokeStyle = q.color; ctx.lineWidth = Math.max(1, s * 0.5);
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.04, q.y - q.vy * 0.04); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(0.3, s), 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }
    if (effects.length || parts.length) requestAnimationFrame(loop);
    else { running = false; ctx.clearRect(0, 0, W, H); }
  }

  function add(e) {
    return new Promise(res => {
      e.t0 = performance.now() + (e.delay || 0);
      e.res = res;
      effects.push(e);
      start();
    });
  }

  function emit(x, y, o) {
    const n = o.n || 10;
    for (let i = 0; i < n; i++) {
      const ang = o.angle != null ? o.angle + rand(-(o.spread || 0.6), (o.spread || 0.6)) : rand(0, 6.283);
      const sp = rand(o.speedMin != null ? o.speedMin : 40, o.speedMax || 200);
      parts.push({
        x: x + rand(-(o.jx || 0), (o.jx || 0)), y: y + rand(-(o.jy || 0), (o.jy || 0)),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        g: o.g == null ? 0 : o.g, drag: o.drag || 0,
        life: rand(o.lifeMin || 0.3, o.lifeMax || 0.7), t: 0,
        size: rand(o.sizeMin || 2, o.sizeMax || 5),
        color: Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : (o.color || '#fff'),
        blend: o.blend, shape: o.shape, alpha: o.alpha, shrink: o.shrink
      });
    }
    start();
  }

  function glow(c, x, y, r, color, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalAlpha = a == null ? 1 : a;
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
  }

  function drawImg(c, name, x, y, w, rot, alpha, blend, sy, sx) {
    const im = imgs[name]; if (!im) return;
    const h = w * im.height / im.width;
    c.globalAlpha = Math.max(0, Math.min(1, alpha == null ? 1 : alpha));
    if (blend) c.globalCompositeOperation = blend;
    c.translate(x, y);
    if (sy || sx) c.scale(sx || 1, sy || 1);
    if (rot) c.rotate(rot);
    c.drawImage(im, -w / 2, -h / 2, w, h);
  }

  /* ----- Effets prêts à l'emploi ----- */
  const FX = {
    W, H, imgs, loadImages, add, emit, glow, drawImg, ease, rand,

    spark(x, y, o = {}) {
      const col = o.color || '#fff', col2 = o.color2 || '#ffd35a';
      const n = o.rays || 8, R = (o.size || 60);
      const rot = rand(0, 3);
      FX.emit(x, y, { n: 12, speedMin: 80, speedMax: 320, drag: 4, color: [col, col2], sizeMin: 2, sizeMax: 4, lifeMin: .2, lifeMax: .45, blend: 'lighter' });
      return add({
        dur: o.dur || 260,
        draw(c, p) {
          const k = ease.out(p);
          c.globalCompositeOperation = 'lighter';
          glow(c, x, y, R * 0.8 * (1 - p * .3), col2, 0.7 * (1 - p));
          c.globalAlpha = 1 - p;
          c.strokeStyle = col; c.lineWidth = 3 * (1 - p) + 1;
          for (let i = 0; i < n; i++) {
            const a = rot + i * 6.283 / n;
            c.beginPath();
            c.moveTo(x + Math.cos(a) * R * 0.25 * k, y + Math.sin(a) * R * 0.25 * k);
            c.lineTo(x + Math.cos(a) * R * k, y + Math.sin(a) * R * k);
            c.stroke();
          }
        }
      });
    },

    ring(x, y, r0, r1, dur, o = {}) {
      return add({
        delay: o.delay || 0, dur,
        draw(c, p) {
          const k = (o.ease || ease.out)(p);
          c.globalCompositeOperation = o.blend || 'lighter';
          c.globalAlpha = (o.alpha == null ? 1 : o.alpha) * (1 - p);
          c.strokeStyle = o.color || '#fff';
          c.lineWidth = (o.lw || 6) * (1 - p * .7);
          c.beginPath();
          c.ellipse(x, y, r0 + (r1 - r0) * k, (r0 + (r1 - r0) * k) * (o.squash || 1), 0, 0, 6.283);
          c.stroke();
        }
      });
    },

    slash(x, y, dir, o = {}) {
      const R = o.size || 90, a0 = o.a0 != null ? o.a0 : -1.2, a1 = o.a1 != null ? o.a1 : 1.2;
      return add({
        dur: o.dur || 220,
        draw(c, p) {
          c.globalCompositeOperation = 'lighter';
          const head = ease.out(Math.min(1, p * 1.6));
          const tail = Math.max(0, (p - .25) / .75);
          c.translate(x, y); c.scale(dir, 1);
          c.strokeStyle = o.color || '#fff'; c.lineCap = 'round';
          c.globalAlpha = 1 - p * .6;
          for (let w = 0; w < 3; w++) {
            c.lineWidth = (14 - w * 4) * (1 - p * .6);
            c.strokeStyle = w === 0 ? (o.color2 || '#ffb347') : (w === 1 ? (o.color || '#fff') : '#fff');
            c.beginPath();
            c.arc(-R * .2, 0, R, a0 + (a1 - a0) * tail, a0 + (a1 - a0) * head);
            c.stroke();
          }
        }
      });
    },

    projectile(from, to, dur, o = {}) {
      return add({
        dur,
        draw(c, p) {
          const k = o.ease ? o.ease(p) : p;
          const x = from.x + (to.x - from.x) * k;
          const y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * (o.arc || 0);
          if (o.trail) {
            FX.emit(x, y, { n: 2, speedMin: 0, speedMax: 30, color: o.trail, sizeMin: 2, sizeMax: 5, lifeMin: .15, lifeMax: .3, blend: 'lighter' });
          }
          o.draw(c, x, y, p, k);
        }
      });
    },

    splash(x, y, o = {}) {
      const cols = o.colors || ['#bdf3ff', '#6fd8ff', '#ffffff', '#2d9cf0'];
      FX.emit(x, y, { n: o.n || 26, angle: -1.57, spread: 1.3, speedMin: 90, speedMax: 340, g: 700, color: cols, sizeMin: 2, sizeMax: 5.5, lifeMin: .35, lifeMax: .75, shrink: false });
      FX.ring(x, y + 6, 6, o.r || 60, 320, { color: '#bdf3ff', lw: 5, squash: .4, blend: 'source-over' });
      return FX.ring(x, y, 4, (o.r || 60) * .7, 260, { color: '#fff', lw: 3, squash: .6, delay: 40 });
    },

    fire(x, y, o = {}) {
      FX.emit(x, y, { n: o.n || 20, angle: -1.57, spread: .9, speedMin: 40, speedMax: 220, g: -120, color: ['#ff3b1f', '#ff8a1f', '#ffd24a', '#fff2a8'], sizeMin: 3, sizeMax: 9, lifeMin: .35, lifeMax: .9, blend: 'lighter', jx: o.jx || 12, jy: o.jy || 6 });
    },

    smoke(x, y, n = 14) {
      FX.emit(x, y, { n, angle: -1.57, spread: 1.2, speedMin: 20, speedMax: 120, g: -30, drag: 1, color: ['#3a2a30', '#54393f', '#2a1f26'], sizeMin: 10, sizeMax: 26, lifeMin: .8, lifeMax: 1.6, alpha: .55, shrink: false, jx: 40, jy: 20 });
    }
  };

  /* ==================  SFX (WebAudio, aucune ressource externe)  ================== */
  let ac = null, master = null, muted = false;
  function ensure() {
    if (muted) return false;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC(); master = ac.createGain(); master.gain.value = .3; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return true;
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (!ensure()) return;
    const t = ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(vol || .3, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02);
  }
  function noise(dur, vol, freq, delay, q) {
    if (!ensure()) return;
    const t = ac.currentTime + (delay || 0);
    const len = Math.max(1, (ac.sampleRate * dur) | 0);
    const buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(); s.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 1500; if (q) f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(vol || .4, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  FX.sfx = {
    setMuted(m) { muted = m; },
    isMuted() { return muted; },
    unlock() { ensure(); },
    coin() { tone(880, .08, 'triangle', .25, 1.6); tone(1320, .1, 'triangle', .18, 1.2, .06); },
    clash() { noise(.18, .5, 4000); tone(220, .15, 'sawtooth', .25, .5); },
    hit() { noise(.14, .6, 2500); tone(150, .12, 'square', .3, .4); },
    heavy() { noise(.3, .8, 1800); tone(90, .3, 'sawtooth', .4, .4); },
    boom() { noise(1.3, 1, 900); tone(60, 1.1, 'sawtooth', .6, .3); tone(110, .8, 'square', .3, .3, .02); },
    whoosh() { noise(.25, .3, 3000, 0, 1); tone(300, .25, 'sine', .15, 2); },
    splash() { noise(.25, .5, 3500); tone(600, .15, 'sine', .15, .5); },
    charge() { tone(200, .9, 'sawtooth', .18, 4); tone(400, .9, 'sine', .15, 3); },
    laser() { tone(180, 1.2, 'sawtooth', .35, 1.5); noise(1.2, .45, 5000); tone(360, 1.1, 'square', .15, 1.2); },
    fire() { noise(.4, .45, 2200); tone(240, .35, 'triangle', .2, .5); },
    ko() { tone(300, .9, 'sawtooth', .35, .2); noise(.6, .5, 1200); },
    select() { tone(660, .07, 'square', .18, 1.3); },
    pop() { tone(520, .06, 'triangle', .22, 1.5); }
  };

  root.FX = FX;
})(window);
