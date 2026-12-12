/* ==========================================================
   GAME — interface, déroulé des tours, animations des skills
   ========================================================== */
(function () {
  'use strict';
  const E = window.Engine, FX = window.FX, sfx = FX.sfx;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const params = new URLSearchParams(location.search);
  const SPEED = params.get('fast') ? 0.15 : 1;
  const sleep = ms => new Promise(r => setTimeout(r, ms * SPEED));
  const ease = FX.ease, rand = FX.rand;

  const GROUND = 440;
  const HOME = [250, 710];
  const DIR = [1, -1];

  /* ---------- Sprites (hauteur affichée, point d'ancrage des pieds) ---------- */
  const SPR = {
    megumin: {
      idle:   { src: 'assets/megumin_idle.png',   h: 230, ax: 0.70, flip: true },
      attack: { src: 'assets/megumin_attack.png', h: 213, ax: 0.71 },
      chestY: 120, handY: 130, handDx: 55
    },
    lapis: {
      idle:   { src: 'assets/lapis_idle.png',   h: 240, ax: 0.50 },
      attack: { src: 'assets/lapis_attack.png', h: 214, ax: 0.50 },
      chestY: 135, handY: 120, handDx: 45
    },
    garnet: { src: 'assets/garnet.png', h: 270, ax: 0.45 }
  };

  /* ---------- État global ---------- */
  let mode = 'local';
  let sel = ['megumin', 'lapis'];
  let state = null;
  let ui = [null, null];
  let busy = false;
  let battleToken = 0;
  const F = [null, null];

  /* ======================= Chargement ======================= */
  const imgReady = FX.loadImages({
    circle_small: 'assets/circle_small.png',
    circle_mid: 'assets/circle_mid.png',
    circle_big: 'assets/circle_big.png'
  });

  /* ======================= Écran titre ======================= */
  function buildTitle() {
    $$('.pick').forEach(box => {
      const side = +box.dataset.side;
      const list = box.querySelector('.pick-list');
      list.innerHTML = '';
      Object.values(E.CHARACTERS).forEach(c => {
        const d = document.createElement('button');
        d.className = 'pcard' + (sel[side] === c.id ? ' sel' : '');
        d.innerHTML = `
          <div class="portrait"><img src="${SPR[c.id].idle.src}" alt="${c.name}"></div>
          <div class="pn">${c.name}</div><div class="po">${c.origin}</div>
          <div class="ph">❤ ${c.hp} HP</div>
          <ul>${c.skills.map((s, i) => `<li>${i + 1}. ${s.name}</li>`).join('')}</ul>`;
        d.onclick = () => { sel[side] = c.id; sfx.select(); buildTitle(); };
        list.appendChild(d);
      });
    });
    $('#p2-title').textContent = mode === 'ai' ? 'Adversaire (IA)' : 'Joueur 2';
    $$('.mode-row .chip').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  }
  $$('.mode-row .chip').forEach(b => b.onclick = () => { mode = b.dataset.mode; sfx.select(); buildTitle(); });
  $('#btn-start').onclick = () => { sfx.unlock(); startBattle(); };
  $('#btn-rules').onclick = showRules;

  function showOverlay(html) { $('#ov-content').innerHTML = html; $('#overlay').classList.remove('hidden'); }
  function hideOverlay() { $('#overlay').classList.add('hidden'); }

  function showRules() {
    showOverlay(`
      <h2>Comment jouer ?</h2>
      <ul>
        <li>Chaque tour, <b>chaque joueur choisit un skill</b> (1, 2 ou 3). Les skills 2 et 3 coûtent de l'<b>énergie ⚡</b> (+1 par tour, max 6).</li>
        <li>Les deux skills <b>s'affrontent (clash)</b> : chaque skill a des <b>pièces</b>. À chaque manche, on lance toutes les pièces restantes ;
            chaque <b>face</b> ajoute de la puissance. Le plus puissant fait <b>perdre une pièce</b> à l'autre.</li>
        <li>Quand un skill n'a plus de pièce, il est <b>annulé</b> (l'énergie est perdue). Les pièces restantes du vainqueur <b>frappent</b> : plus il en reste, plus ça fait mal.</li>
        <li><b>🔥 Brûlure</b> : dégâts en fin de tour pendant plusieurs tours (cumulable).</li>
        <li><b>⬇ Faiblesse</b> : la cible inflige 25 % de dégâts en moins.</li>
        <li>Megumin : l'<b>Explosion</b> n'a qu'une pièce (très risqué) et l'épuise au tour suivant.</li>
        <li>Le premier à tomber à 0 HP perd.</li>
      </ul>
      <p style="font-size:13px">Mode 2 joueurs sur le même écran : celui qui ne joue pas détourne les yeux pendant le choix !</p>
      <div class="row"><button class="big-btn" id="ov-ok" style="font-size:16px;padding:10px 26px">Compris</button></div>`);
    $('#ov-ok').onclick = hideOverlay;
  }

  /* ======================= Mise en place du combat ======================= */
  function buildFighter(side, charId) {
    const el = $('#f' + side);
    const inner = el.querySelector('.inner');
    inner.innerHTML = '';
    const cfg = SPR[charId];
    const imgs = {};
    ['idle', 'attack'].forEach(pose => {
      const c = cfg[pose];
      const im = document.createElement('img');
      im.className = 'spr'; im.src = c.src; im.draggable = false;
      im.style.height = c.h + 'px';
      im.style.transformOrigin = `${c.ax * 100}% 100%`;
      im.style.transform = `translateX(${-c.ax * 100}%) scaleX(${(side === 0 ? 1 : -1) * (c.flip ? -1 : 1)})`;
      if (pose === 'attack') im.style.display = 'none';
      inner.appendChild(im);
      imgs[pose] = im;
    });
    el.classList.toggle('right', side === 1);
    el.className = 'fighter' + (side === 1 ? ' right' : '');
    inner.className = 'inner bob';
    F[side] = { el, inner, imgs, charId, x: HOME[side], y: GROUND };
    placeF(side);
  }
  function placeF(side) { const f = F[side]; f.el.style.transform = `translate(${f.x}px,${f.y}px)`; }
  function setPose(side, pose) {
    const f = F[side];
    f.imgs.idle.style.display = pose === 'idle' ? '' : 'none';
    f.imgs.attack.style.display = pose === 'attack' ? '' : 'none';
  }
  function setLying(side, v) { F[side].inner.classList.toggle('lying', !!v); }

  function tween(ms, fn, easing) {
    ms = Math.max(1, ms * SPEED);
    easing = easing || (t => t);
    return new Promise(res => {
      const t0 = performance.now();
      (function step(now) {
        const p = Math.min(1, (now - t0) / ms);
        fn(easing(p), p);
        if (p < 1) requestAnimationFrame(step); else res();
      })(t0);
    });
  }
  function moveF(side, x, ms, easing) {
    const f = F[side], x0 = f.x;
    return tween(ms, k => { f.x = x0 + (x - x0) * k; placeF(side); }, easing || ease.out);
  }
  const chest = side => ({ x: F[side].x, y: GROUND - SPR[F[side].charId].chestY });
  const hand = side => {
    const s = SPR[F[side].charId];
    return { x: F[side].x + DIR[side] * s.handDx, y: GROUND - s.handY };
  };

  function fitStage() {
    const wrap = $('#stage-wrap'), stage = $('#stage');
    const panelH = Math.min(300, innerHeight * 0.42);
    const sc = Math.min(wrap.parentElement.clientWidth / 960, Math.max(0.45, (innerHeight - panelH - 8) / 540));
    stage.style.transform = `scale(${sc})`;
    wrap.style.height = Math.round(540 * sc) + 'px';
  }
  window.addEventListener('resize', fitStage);

  function startBattle() {
    battleToken++;
    state = E.createState(sel[0], sel[1]);
    ui = [0, 1].map(i => ({
      hp: state.units[i].hp, energy: state.units[i].energy,
      status: { burn: null, weak: null, tired: null }
    }));
    hideOverlay();
    $('#screen-title').classList.add('hidden');
    $('#screen-battle').classList.remove('hidden');
    $('#clash').classList.remove('show');
    $('#popups').innerHTML = ''; $('#summons').innerHTML = '';
    buildFighter(0, sel[0]); buildFighter(1, sel[1]);
    [0, 1].forEach(i => { initHud(i); renderEnergy(i); renderChips(i); });
    $('#turn-badge').textContent = 'TOUR 1';
    $('#log').innerHTML = '';
    fitStage();
    imgReady.then(async () => {
      busy = true;
      const tk = battleToken;
      banner('PRÊTS ?', '#fff', true); await sleep(900);
      banner('COMBAT !', '#ffd35a'); sfx.clash(); await sleep(900);
      busy = false;
      if (tk === battleToken) pickPhase(tk);
    });
  }

  $('#btn-quit').onclick = () => {
    battleToken++;
    $('#screen-battle').classList.add('hidden');
    $('#screen-title').classList.remove('hidden');
    hideOverlay(); busy = false;
  };
  $('#btn-mute').onclick = () => {
    const m = !sfx.isMuted(); sfx.setMuted(m);
    $('#btn-mute').textContent = m ? '🔇' : '🔊';
  };

  /* ======================= HUD ======================= */
  const nameOf = i => E.CHARACTERS[state.units[i].charId].name;
  const playerLabel = i => (mode === 'ai' && i === 1) ? 'IA' : `Joueur ${i + 1}`;

  function initHud(i) {
    const c = E.CHARACTERS[state.units[i].charId];
    const h = $('#hud' + i);
    h.querySelector('.hud-name').textContent = `${playerLabel(i)} · ${c.name}`;
    const track = h.querySelector('.hp-track');
    track.style.width = Math.round(c.hp / E.HP_BAR_SCALE * 400) + 'px';
    h.querySelector('.hp-fill').style.width = '100%';
    h.querySelector('.hp-ghost').style.width = '100%';
    h.querySelector('.hp-text').textContent = `${c.hp} / ${c.hp}`;
  }
  function renderHp(i) {
    const h = $('#hud' + i), u = state.units[i];
    const pct = Math.max(0, ui[i].hp / u.maxHp * 100) + '%';
    h.querySelector('.hp-fill').style.width = pct;
    h.querySelector('.hp-ghost').style.width = pct;
    h.querySelector('.hp-text').textContent = `${ui[i].hp} / ${u.maxHp}`;
  }
  function renderEnergy(i) {
    const box = $('#hud' + i + ' .energy');
    box.innerHTML = '';
    for (let k = 0; k < E.ENERGY_MAX; k++) {
      const p = document.createElement('div');
      p.className = 'pip' + (k < ui[i].energy ? ' on' : '');
      box.appendChild(p);
    }
  }
  function renderChips(i) {
    const box = $('#hud' + i + ' .chips');
    const s = ui[i].status;
    box.innerHTML = '';
    if (s.burn) box.insertAdjacentHTML('beforeend', `<span class="schip burn">🔥 Brûlure ${s.burn.pot} · ${s.burn.dur}t</span>`);
    if (s.weak) box.insertAdjacentHTML('beforeend', `<span class="schip weak">⬇ Faiblesse · ${s.weak.dur}t</span>`);
    if (s.tired) box.insertAdjacentHTML('beforeend', `<span class="schip tired">💤 Épuisée</span>`);
    F[i].el.classList.toggle('burning', !!s.burn);
    F[i].el.classList.toggle('weak', !!s.weak);
  }
  function L(msg) {
    const log = $('#log');
    const d = document.createElement('div'); d.textContent = msg; log.appendChild(d);
    while (log.children.length > 6) log.removeChild(log.firstChild);
  }

  /* ======================= Popups, bannières, secousses ======================= */
  function popup(x, y, text, cls) {
    const d = document.createElement('div');
    d.className = 'pop ' + (cls || '');
    d.textContent = text;
    d.style.left = (x + rand(-16, 16)) + 'px'; d.style.top = y + 'px';
    $('#popups').appendChild(d);
    setTimeout(() => d.remove(), 1200);
  }
  function banner(text, color, small) {
    const b = $('#banner');
    b.textContent = text; b.style.color = color || '#fff';
    b.classList.remove('show', 'small'); void b.offsetWidth;
    if (small) b.classList.add('small');
    b.classList.add('show');
  }
  function shake(big) {
    const s = $('#stage');
    s.classList.remove('shake', 'shake-big'); void s.offsetWidth;
    s.classList.add(big ? 'shake-big' : 'shake');
  }
  function whiteFlash(ms, peak) {
    const f = $('#flash');
    return tween(ms, (k, p) => { f.style.opacity = String((p < .15 ? p / .15 : 1 - (p - .15) / .85) * (peak || 1)); }).then(() => { f.style.opacity = '0'; });
  }

  /* ======================= Hit : applique les dégâts à l'écran ======================= */
  function makeHitFn(e, a, d) {
    const done = new Set();
    const fn = async (i, o = {}) => {
      if (done.has(i)) return; done.add(i);
      const h = e.hits[i]; if (!h) return;
      ui[d].hp = h.hpAfter; renderHp(d);
      const c = chest(d);
      popup(c.x, c.y - 30, String(h.dmg), h.heads ? 'heads' : '');
      sfx[o.heavy ? 'heavy' : 'hit']();
      const f = F[d];
      f.el.classList.add('flash');
      setTimeout(() => { f.el.classList.remove('flash'); f.el.classList.add('hurt'); }, 70 * SPEED + 5);
      setTimeout(() => f.el.classList.remove('hurt'), 260 * SPEED + 20);
      shake(!!o.heavy);
      const kb = (o.heavy ? 36 : 16) * DIR[a];
      const x0 = f.x;
      tween(90, k => { f.x = x0 + kb * k; placeF(d); }, ease.out).then(() =>
        tween(220, k => { f.x = x0 + kb * (1 - k); placeF(d); }, ease.out));
    };
    fn.rest = async () => { for (let i = 0; i < e.hits.length; i++) await fn(i); };
    return fn;
  }

  /* ======================= Animations des skills ======================= */
  function fireRing(x, y, s) {
    s = s || 1;
    FX.add({
      dur: 1000,
      draw(c, p) {
        const k = ease.out(Math.min(1, p * 3.5));
        const a = p < .65 ? 1 : 1 - (p - .65) / .35;
        FX.glow(c, x, y - 8, 150 * s * k, 'rgba(255,120,30,.55)', a * .7);
        FX.drawImg(c, 'circle_small', x, y, 250 * s * (.25 + .75 * k), p * 2.2, a * .95, 'lighter', .36);
      }
    });
    let n = 0;
    const iv = setInterval(() => {
      for (let k = 0; k < 3; k++) {
        const ang = rand(0, 6.283);
        FX.fire(x + Math.cos(ang) * 105 * s, y - 6 + Math.sin(ang) * 36 * s, { n: 3, jx: 3, jy: 2 });
      }
      if (++n > 12) clearInterval(iv);
    }, 55 * Math.max(.2, SPEED));
  }

  function waterBallDraw(c, x, y, p) {
    c.globalCompositeOperation = 'source-over';
    FX.glow(c, x, y, 34, 'rgba(120,220,255,.9)', .55);
    const g = c.createRadialGradient(x - 5, y - 6, 1, x, y, 17);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.35, '#a8ecff'); g.addColorStop(1, '#2d9cf0');
    c.globalAlpha = .95; c.fillStyle = g;
    c.beginPath(); c.arc(x, y, 16, 0, 6.283); c.fill();
    c.strokeStyle = '#e9fbff'; c.lineWidth = 2; c.globalAlpha = .8; c.stroke();
  }

  const ANIMS = {
    /* ---------- MEGUMIN 1 : coup de bâton ---------- */
    'megumin:staff': async c => {
      const { a, d, dir } = c;
      setPose(a, 'attack');
      await moveF(a, F[d].x - dir * 120, 230, ease.out); sfx.whoosh();
      for (let i = 0; i < c.e.hits.length; i++) {
        const t = chest(d);
        FX.slash(t.x - dir * 25, t.y - 10, dir, { size: 105, a0: -1.35, a1: 1.35, color: '#fff', color2: '#ff9a4a', dur: 230 });
        sfx.whoosh();
        moveF(a, F[a].x + dir * 26, 90, ease.out);
        await sleep(120);
        FX.spark(t.x - dir * 10, t.y, { size: 70, color2: '#ffb36a' });
        await c.hit(i);
        await sleep(200);
        if (i < c.e.hits.length - 1) await moveF(a, F[a].x - dir * 18, 90);
      }
      await sleep(150);
      await moveF(a, HOME[a], 260);
    },

    /* ---------- MEGUMIN 2 : potion rouge + cercle de feu ---------- */
    'megumin:potion': async c => {
      const { a, d, dir } = c;
      setPose(a, 'attack');
      await sleep(180);
      for (let i = 0; i < c.e.hits.length; i++) {
        const from = hand(a), to = { x: F[d].x, y: GROUND - 60 };
        sfx.whoosh();
        await FX.projectile(from, to, 480, {
          arc: 130, ease: t => t,
          draw(cx, x, y, p) {
            cx.translate(x, y); cx.rotate(p * 14 * dir);
            cx.fillStyle = '#ff3a3a'; cx.strokeStyle = '#fff'; cx.lineWidth = 2;
            cx.beginPath(); cx.arc(0, 5, 10, 0, 6.283); cx.fill(); cx.stroke();
            cx.fillStyle = '#e8e8ee'; cx.fillRect(-3.5, -12, 7, 9);
            cx.fillStyle = '#8b5a2b'; cx.fillRect(-4.5, -16, 9, 5);
          },
          trail: ['#ff6a3a', '#ffb347']
        });
        FX.emit(to.x, to.y, { n: 18, speedMin: 60, speedMax: 260, g: 500, color: ['#ff2a2a', '#ff8a3a', '#fff'], sizeMin: 2, sizeMax: 5, lifeMin: .3, lifeMax: .7 });
        sfx.fire();
        fireRing(F[d].x, GROUND + 4, 1);
        await sleep(90);
        await c.hit(i);
        await sleep(i < c.e.hits.length - 1 ? 320 : 700);
      }
    },

    /* ---------- MEGUMIN 3 : EXPLOSION ---------- */
    'megumin:explosion': async c => {
      const { a, d, dir } = c;
      setPose(a, 'attack');
      const ax = F[a].x, tx = F[d].x, cy = GROUND - 175;
      sfx.charge();
      const T = 1900;
      const circles = FX.add({
        dur: T + 650,
        draw(cx, p, t) {
          const ms = p * (T + 650);
          const fade = ms > T ? Math.max(0, 1 - (ms - T) / 650) : 1;
          const defs = [
            { name: 'circle_big',   x: tx,              y: cy,      w: 340, t0: 700,  rot: t * 0.0006 },
            { name: 'circle_mid',   x: (ax + tx) / 2,   y: cy - 4,  w: 235, t0: 350,  rot: -t * 0.0012 },
            { name: 'circle_small', x: ax + dir * 95,   y: cy + 8,  w: 150, t0: 0,    rot: t * 0.0018 }
          ];
          defs.forEach(o => {
            const k = Math.max(0, Math.min(1, (ms - o.t0) / 450));
            if (k <= 0) return;
            cx.save();
            FX.glow(cx, o.x, o.y, o.w * .6 * ease.out(k), 'rgba(255,110,40,.5)', .45 * fade);
            FX.drawImg(cx, o.name, o.x, o.y, o.w * ease.back(k), o.rot, ease.out(k) * fade, 'lighter', 1, .55);
            cx.restore();
          });
        }
      });
      // étincelles qui convergent
      let ti = 0;
      const iv = setInterval(() => {
        ti++;
        for (let k = 0; k < 3; k++) {
          const sx = tx + rand(-260, 260), sy = cy + rand(-200, 160);
          const ang = Math.atan2(cy - sy, tx - sx);
          FX.emit(sx, sy, { n: 1, angle: ang, spread: .05, speedMin: 260, speedMax: 420, color: ['#ffd24a', '#ff7a2a', '#fff'], sizeMin: 2, sizeMax: 4, lifeMin: .35, lifeMax: .5, blend: 'lighter', shape: 'line' });
        }
        if (ti * 45 > 1500) clearInterval(iv);
      }, 45 * Math.max(.2, SPEED));
      await sleep(T - 450);
      banner('EXPLOSION !', '#ff7a2a');
      await sleep(450);

      // --- boum ---
      sfx.boom();
      whiteFlash(700, .95);
      shake(true);
      const ex = tx, ey = GROUND - 90;
      FX.add({
        dur: 1500,
        draw(cx, p) {
          const k = ease.out(p), fade = 1 - p;
          cx.globalCompositeOperation = 'lighter';
          const r = 70 + 330 * k;
          const g = cx.createRadialGradient(ex, ey, 0, ex, ey, r);
          g.addColorStop(0, `rgba(255,255,230,${fade})`);
          g.addColorStop(.25, `rgba(255,210,90,${fade * .9})`);
          g.addColorStop(.6, `rgba(255,90,30,${fade * .6})`);
          g.addColorStop(1, 'rgba(120,20,10,0)');
          cx.fillStyle = g; cx.beginPath(); cx.arc(ex, ey, r, 0, 6.283); cx.fill();
          FX.drawImg(cx, 'circle_big', ex, ey, 300 + 620 * k, p * 2, fade * .9, 'lighter', 1);
        }
      });
      FX.ring(ex, GROUND + 6, 20, 560, 900, { color: '#ffe4a0', lw: 12, squash: .28 });
      FX.ring(ex, ey, 20, 420, 700, { color: '#fff', lw: 8, delay: 60 });
      FX.emit(ex, ey, { n: 110, speedMin: 120, speedMax: 700, drag: 1.5, g: 280, color: ['#ff3b1f', '#ff8a1f', '#ffd24a', '#fff'], sizeMin: 3, sizeMax: 10, lifeMin: .6, lifeMax: 1.5, blend: 'lighter' });
      for (let k = 0; k < 4; k++) setTimeout(() => { FX.fire(ex + rand(-120, 120), GROUND, { n: 14, jx: 30 }); FX.smoke(ex + rand(-100, 100), GROUND - 40, 8); }, k * 160 * SPEED);
      await sleep(160);
      await c.hit(0, { heavy: true });
      await sleep(900);
      setPose(a, 'idle');
      await circles;
      await sleep(250);
    },

    /* ---------- LAPIS 1 : boule d'eau ---------- */
    'lapis:ball': async c => {
      const { a, d, dir } = c;
      setPose(a, 'attack');
      await sleep(150);
      for (let i = 0; i < c.e.hits.length; i++) {
        const from = hand(a), to = chest(d);
        sfx.whoosh();
        FX.ring(from.x, from.y, 6, 34, 260, { color: '#bdf3ff', lw: 4 });
        await FX.projectile(from, to, 420, { arc: 40, ease: t => t * t * .6 + t * .4, draw: waterBallDraw, trail: ['#9fe6ff', '#fff'] });
        sfx.splash();
        FX.splash(to.x - dir * 8, to.y, { r: 70, n: 32 });
        await c.hit(i);
        await sleep(i < c.e.hits.length - 1 ? 150 : 450);
      }
    },

    /* ---------- LAPIS 2 : Grenat apparaît et frappe ---------- */
    'lapis:garnet': async c => {
      const { a, d, dir } = c;
      setPose(a, 'attack');
      const g = SPR.garnet;
      const box = document.createElement('div'); box.className = 'summon';
      const im = document.createElement('img'); im.src = g.src; im.style.height = g.h + 'px';
      im.style.transformOrigin = `${g.ax * 100}% 100%`;
      im.style.transform = `translateX(${-g.ax * 100}%) scaleX(${dir === 1 ? 1 : -1})`;
      box.appendChild(im); $('#summons').appendChild(box);
      let gx = F[a].x + dir * 95;
      const place = (o = 1, s = 1) => { box.style.transform = `translate(${gx}px,${GROUND}px) scale(${s})`; box.style.opacity = o; box.style.transformOrigin = '0 0'; };
      place(0, .6);
      sfx.splash();
      FX.ring(gx, GROUND + 6, 10, 110, 520, { color: '#bdf3ff', lw: 6, squash: .3, blend: 'source-over' });
      FX.splash(gx, GROUND - 20, { r: 80, n: 30 });
      await tween(380, k => place(k, .6 + .4 * ease.back(k)), ease.out);
      await sleep(120);
      // dash
      const tx = F[d].x - dir * 100;
      sfx.whoosh();
      const g0 = gx;
      await tween(210, k => { gx = g0 + (tx - g0) * k; place(); }, ease.in);
      for (let i = 0; i < c.e.hits.length; i++) {
        const t = chest(d);
        const gx0 = gx;
        await tween(70, k => { gx = gx0 + dir * 34 * k; place(1, 1 + .06 * k); }, ease.out);
        FX.spark(t.x - dir * 25, t.y - 20, { size: 85, color: '#e9fbff', color2: '#6fd8ff' });
        FX.ring(t.x - dir * 20, t.y - 20, 8, 70, 260, { color: '#9fe6ff', lw: 5 });
        await c.hit(i, { heavy: i === c.e.hits.length - 1 && c.e.hits.length > 1 });
        const gx1 = gx;
        await tween(160, k => { gx = gx1 - dir * 34 * k; place(1, 1.06 - .06 * k); }, ease.out);
        await sleep(60);
      }
      // disparition
      sfx.splash();
      FX.splash(gx, GROUND - 120, { r: 90, n: 34 });
      FX.emit(gx, GROUND - 120, { n: 30, speedMin: 30, speedMax: 220, g: 400, color: ['#9fe6ff', '#fff', '#6fd8ff'], sizeMin: 3, sizeMax: 7, lifeMin: .4, lifeMax: .9, shrink: false, jy: 80, jx: 40 });
      await tween(380, k => place(1 - k, 1 - .15 * k), ease.in);
      box.remove();
      await sleep(250);
    },

    /* ---------- LAPIS 3 : laser d'eau ---------- */
    'lapis:laser': async c => {
      const { a, d, dir } = c;
      setPose(a, 'attack');
      const H0 = hand(a);
      const hx = H0.x + dir * 12, hy = H0.y - 8;
      sfx.charge();
      // charge
      const CH = 1000;
      FX.add({
        dur: CH,
        draw(cx, p, t) {
          const r = 6 + 54 * ease.out(p);
          cx.globalCompositeOperation = 'lighter';
          FX.glow(cx, hx, hy, r * 2.4, 'rgba(90,200,255,.9)', .55 + .3 * p);
          FX.glow(cx, hx, hy, r, '#ffffff', 1);
          cx.strokeStyle = '#bdf3ff'; cx.lineWidth = 3; cx.globalAlpha = .8;
          for (let k = 0; k < 3; k++) {
            const ang = t * 0.012 + k * 2.09;
            cx.beginPath(); cx.arc(hx, hy, r * 1.35, ang, ang + 1.1); cx.stroke();
          }
        }
      });
      let ci = 0;
      const civ = setInterval(() => {
        ci++;
        const ang = rand(0, 6.283), dist = rand(90, 160);
        const sx = hx + Math.cos(ang) * dist, sy = hy + Math.sin(ang) * dist;
        FX.emit(sx, sy, { n: 2, angle: Math.atan2(hy - sy, hx - sx), spread: .05, speedMin: 200, speedMax: 340, color: ['#bdf3ff', '#fff', '#6fd8ff'], sizeMin: 2, sizeMax: 4, lifeMin: .25, lifeMax: .45, blend: 'lighter' });
        if (ci * 40 > CH) clearInterval(civ);
      }, 40 * Math.max(.2, SPEED));
      FX.ring(F[a].x, GROUND + 6, 20, 150, 900, { color: '#6fd8ff', lw: 5, squash: .3, blend: 'source-over' });
      await sleep(CH);
      banner("RAYON D'EAU !", '#6fd8ff');

      // beam
      sfx.laser();
      shake(true);
      const BEAM = 1500;
      const targetY = chest(d).y;
      const len = dir === 1 ? 960 - hx + 40 : hx + 40;
      const nHits = c.e.hits.length;
      FX.add({
        dur: BEAM,
        draw(cx, p, t) {
          const grow = ease.back(Math.min(1, p * 7));
          const end = p > .86 ? Math.max(0, (1 - p) / .14) : 1;
          const h = 150 * grow * end;
          if (h <= 1) return;
          cx.translate(hx, hy + (targetY - hy) * 0); cx.scale(dir, 1);
          cx.globalCompositeOperation = 'lighter';
          const g = cx.createLinearGradient(0, -h / 2, 0, h / 2);
          g.addColorStop(0, 'rgba(30,120,255,0)'); g.addColorStop(.25, 'rgba(60,170,255,.75)');
          g.addColorStop(.5, 'rgba(210,250,255,1)'); g.addColorStop(.75, 'rgba(60,170,255,.75)'); g.addColorStop(1, 'rgba(30,120,255,0)');
          cx.fillStyle = g;
          cx.beginPath();
          const step = 14;
          for (let x = 0; x <= len; x += step) { const w = Math.sin(x * .05 - t * .03) * 5 * grow; cx.lineTo(x, -h / 2 + w); }
          for (let x = len; x >= 0; x -= step) { const w = Math.sin(x * .06 - t * .035) * 5 * grow; cx.lineTo(x, h / 2 + w); }
          cx.closePath(); cx.fill();
          const hc = h * .38;
          const g2 = cx.createLinearGradient(0, -hc / 2, 0, hc / 2);
          g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(.5, 'rgba(255,255,255,1)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
          cx.fillStyle = g2; cx.fillRect(0, -hc / 2, len, hc);
          FX.glow(cx, 0, 0, h * .75, 'rgba(255,255,255,1)', .9);
          cx.strokeStyle = 'rgba(255,255,255,.7)'; cx.lineWidth = 2;
          for (let k = 0; k < 5; k++) {
            const off = ((t * .5 + k * 90) % 450);
            cx.beginPath(); cx.moveTo(off, -h * .28); cx.lineTo(off + 55, -h * .28); cx.moveTo(off + 30, h * .22); cx.lineTo(off + 90, h * .22); cx.stroke();
          }
        }
      });
      // impacts sur la cible pendant tout le faisceau
      const tc = chest(d);
      let bi = 0;
      const biv = setInterval(() => {
        bi++;
        FX.splash(tc.x - dir * 20, tc.y + rand(-30, 30), { r: 55, n: 10 });
        FX.emit(tc.x, tc.y, { n: 6, angle: dir === 1 ? 0 : Math.PI, spread: 1, speedMin: 200, speedMax: 520, g: 300, color: ['#fff', '#9fe6ff'], sizeMin: 2, sizeMax: 5, lifeMin: .3, lifeMax: .6, blend: 'lighter' });
        if (bi * 70 > BEAM - 150) clearInterval(biv);
      }, 70 * Math.max(.2, SPEED));
      const slots = [.22, .47, .72];
      let last = 0;
      for (let i = 0; i < nHits; i++) {
        const at = BEAM * slots[i];
        await sleep(at - last); last = at;
        FX.spark(tc.x - dir * 20, tc.y, { size: 120, color: '#fff', color2: '#6fd8ff' });
        FX.ring(tc.x, tc.y, 10, 140, 400, { color: '#bdf3ff', lw: 8 });
        await c.hit(i, { heavy: true });
      }
      await sleep(Math.max(0, BEAM - last) + 150);
      FX.splash(tc.x, GROUND - 10, { r: 120, n: 40 });
      await sleep(300);
    }
  };

  async function genericAnim(c) {
    setPose(c.a, 'attack');
    await moveF(c.a, F[c.d].x - c.dir * 120, 220);
    for (let i = 0; i < c.e.hits.length; i++) { await sleep(100); FX.spark(chest(c.d).x, chest(c.d).y); await c.hit(i); await sleep(180); }
    await moveF(c.a, HOME[c.a], 220);
  }

  /* ======================= Clash (UI) ======================= */
  function buildClash(sk, names) {
    [0, 1].forEach(i => {
      const row = $(`#clash .crow[data-side="${i}"]`);
      row.classList.remove('win', 'lose');
      row.querySelector('.cname').textContent = `${names[i]} · ${sk[i].name}`;
      row.querySelector('.cpow').textContent = '';
      const cn = row.querySelector('.coins'); cn.innerHTML = '';
      for (let k = 0; k < sk[i].coins; k++) { const d = document.createElement('div'); d.className = 'coin'; d.textContent = '?'; cn.appendChild(d); }
    });
    $('#clash').classList.add('show');
  }

  /* ======================= Rejeu des évènements du moteur ======================= */
  const H = {
    async turn_start(e) {
      $('#turn-badge').textContent = 'TOUR ' + e.turn;
      L(`— Tour ${e.turn} —`);
    },
    async reveal(e) {
      ui[0].energy = e.energy[0]; ui[1].energy = e.energy[1];
      renderEnergy(0); renderEnergy(1);
      const sk = [0, 1].map(i => E.skillOf(state.units[i], e.choices[i]));
      H._sk = sk;
      [0, 1].forEach(i => { setLying(i, false); setPose(i, 'attack'); });
      [0, 1].forEach(i => L(`${nameOf(i)} utilise ${sk[i].name}`));
      sfx.pop();
      buildClash(sk, [nameOf(0), nameOf(1)]);
      await Promise.all([moveF(0, HOME[0] + 55, 260), moveF(1, HOME[1] - 55, 260)]);
      sfx.whoosh();
      await sleep(250);
    },
    async clash_round(e) {
      const rows = [0, 1].map(i => $(`#clash .crow[data-side="${i}"]`));
      rows.forEach(r => r.classList.remove('win', 'lose'));
      const coinEls = rows.map(r => Array.from(r.querySelectorAll('.coin:not(.gone)')));
      coinEls.forEach(list => list.forEach(el => { el.className = 'coin flipping'; el.textContent = '?'; }));
      rows.forEach(r => r.querySelector('.cpow').textContent = '');
      sfx.coin();
      await sleep(520);
      [0, 1].forEach(i => {
        coinEls[i].forEach((el, k) => {
          const h = e.rolls[i].flips[k];
          el.className = 'coin ' + (h ? 'heads' : 'tails');
          el.textContent = h ? '★' : '✕';
        });
        rows[i].querySelector('.cpow').textContent = String(e.rolls[i].power);
      });
      sfx.coin();
      await sleep(550);
      const mid = { x: 480, y: 300 };
      if (e.roundWinner !== null) {
        const w = e.roundWinner, l = 1 - w;
        rows[w].classList.add('win'); rows[l].classList.add('lose');
        const lastCoin = coinEls[l][coinEls[l].length - 1];
        if (lastCoin) lastCoin.classList.add('gone');
        sfx.clash(); shake(false);
        FX.spark(mid.x + DIR[l] * 30, mid.y, { size: 110, color: '#fff', color2: FX.imgs ? (w === 0 ? '#ff8a5a' : '#6fd8ff') : '#ffd35a' });
        L(`Clash : ${nameOf(0)} ${e.rolls[0].power} vs ${e.rolls[1].power} ${nameOf(1)}`);
      } else {
        FX.spark(mid.x, mid.y, { size: 90 });
        L(`Égalité (${e.rolls[0].power}) ! On relance.`);
      }
      await sleep(650);
    },
    async clash_end(e) {
      if (e.winner === null) { $('#clash').classList.remove('show'); return; }
      const w = e.winner, l = 1 - w;
      L(`${nameOf(w)} remporte le clash (${e.coins[w]} pièce${e.coins[w] > 1 ? 's' : ''} restante${e.coins[w] > 1 ? 's' : ''}).`);
      const c = chest(l);
      popup(c.x, c.y - 40, 'ANNULÉ', 'text cancel');
      F[l].el.classList.add('hurt'); setTimeout(() => F[l].el.classList.remove('hurt'), 250 * SPEED);
      await sleep(450);
      $('#clash').classList.remove('show');
      await Promise.all([moveF(0, HOME[0], 240), moveF(1, HOME[1], 240)]);
      [0, 1].forEach(i => setPose(i, 'idle'));
      await sleep(120);
    },
    async attack(e) {
      const a = e.side, d = 1 - a, dir = DIR[a];
      const u = state.units[a];
      const skill = E.skillOf(u, e.skillIdx);
      const c = { a, d, dir, e };
      c.hit = makeHitFn(e, a, d);
      const key = u.charId + ':' + skill.id;
      await (ANIMS[key] || genericAnim)(c);
      await c.hit.rest();
      // statuts
      for (const st of e.applied) {
        const tgt = st.target;
        const s = ui[tgt].status;
        if (st.type === 'burn') s.burn = { pot: Math.min(12, (s.burn ? s.burn.pot : 0) + st.pot), dur: Math.max(s.burn ? s.burn.dur : 0, st.dur) };
        if (st.type === 'weak') s.weak = { dur: Math.max(s.weak ? s.weak.dur : 0, st.dur) };
        if (st.type === 'tired') s.tired = { dur: st.dur };
        const cc = chest(tgt);
        const label = st.type === 'burn' ? '🔥 Brûlure' : st.type === 'weak' ? '⬇ Faiblesse' : '💤 Épuisée…';
        popup(cc.x, cc.y - 90, label, 'text ' + st.type);
        L(`${nameOf(tgt)} : ${label.replace(/^\S+ /, '')}`);
        renderChips(tgt);
      }
      L(`${nameOf(a)} inflige ${e.hits.reduce((s, h) => s + h.dmg, 0)} dégâts à ${nameOf(d)}.`);
      setPose(a, 'idle');
      if (Math.abs(F[a].x - HOME[a]) > 2) await moveF(a, HOME[a], 220);
      await sleep(250);
    },
    async dot(e) {
      const c = chest(e.side);
      ui[e.side].hp = e.hpAfter; renderHp(e.side);
      popup(c.x, c.y - 20, String(e.dmg), 'dot');
      FX.fire(c.x, GROUND - 20, { n: 22, jx: 30 }); sfx.fire();
      F[e.side].el.classList.add('hurt'); setTimeout(() => F[e.side].el.classList.remove('hurt'), 250 * SPEED);
      L(`${nameOf(e.side)} subit ${e.dmg} dégâts de brûlure.`);
      await sleep(500);
    },
    async ko(e) {
      sfx.ko();
      banner('K.O. !', '#ff5a4a');
      L(`${nameOf(e.side)} est K.O. !`);
      await sleep(600);
      F[e.side].inner.classList.add('dead');
      shake(true);
      await sleep(1300);
    },
    async turn_end(e) {
      [0, 1].forEach(i => {
        ui[i].energy = e.energy[i]; ui[i].hp = e.hp[i]; ui[i].status = e.status[i];
        renderEnergy(i); renderHp(i); renderChips(i);
        if (!state.over) setLying(i, !!e.status[i].tired);
      });
      await sleep(250);
    }
  };

  async function playTurn(choices, tk) {
    busy = true;
    const events = E.resolveTurn(state, choices, Math.random);
    for (const ev of events) {
      if (tk !== battleToken) return;
      if (H[ev.type]) await H[ev.type](ev);
    }
    busy = false;
    if (tk !== battleToken) return;
    if (state.over) return endScreen();
    pickPhase(tk);
  }

  /* ======================= Phase de choix ======================= */
  function expectedDmg(u, s) {
    let t = 0;
    for (let i = 0; i < s.coins; i++) t += (E.basePowerOf(u, s) + s.coinPower * (i + 1) / 2) * s.dmgMul * (u.status.weak ? E.WEAK_MULT : 1);
    return Math.round(t);
  }
  function statusText(s) {
    return (s.hitStatus || []).map(h => h.type === 'burn' ? `🔥 Brûlure ${h.pot} (${h.dur} tours)` : h.type === 'weak' ? `⬇ Faiblesse (${h.dur} tours)` : '').join(' · ')
      + (s.selfStatus ? ' · 💤 Épuisement' : '');
  }

  function chooseSkill(side, tk) {
    return new Promise(resolve => {
      const u = state.units[side], c = E.CHARACTERS[u.charId];
      $('#panel-head').innerHTML = `Tour ${state.turn} · <b class="p${side}">${playerLabel(side)}</b> (${c.name}) — choisis un skill`;
      const box = $('#cards'); box.innerHTML = '';
      const cleanup = () => { document.removeEventListener('keydown', onKey); };
      const pick = i => { cleanup(); sfx.select(); box.innerHTML = ''; $('#panel-head').textContent = 'Les skills s\'affrontent…'; resolve(i); };
      c.skills.forEach((s, i) => {
        const ok = E.canUse(u, i);
        const b = document.createElement('button');
        b.className = 'scard'; b.disabled = !ok.ok;
        b.innerHTML = `
          <span class="k">${i + 1}</span>
          <div class="sn">${s.name}</div>
          <div class="sc">
            <span class="cost ${s.cost ? '' : 'free'}">${s.cost ? '⚡ ' + s.cost : 'Gratuit'}</span>
            <span class="dots">${'<i></i>'.repeat(s.coins)}</span>
            <span>Puiss. ${E.basePowerOf(u, s)} <small>(+${s.coinPower}/★)</small></span>
          </div>
          <div class="sd">${s.desc}</div>
          <div class="sx">≈ ${expectedDmg(u, s)} dégâts ${statusText(s) ? '· ' + statusText(s) : ''}</div>
          ${ok.ok ? '' : `<div class="why">${ok.reason}</div>`}`;
        b.onclick = () => pick(i);
        box.appendChild(b);
      });
      function onKey(ev) {
        const i = ['1', '2', '3'].indexOf(ev.key);
        if (i >= 0 && E.canUse(u, i).ok) pick(i);
      }
      document.addEventListener('keydown', onKey);
    });
  }

  function curtain(side) {
    return new Promise(res => {
      showOverlay(`
        <h2><b class="p${side}">${playerLabel(side)}</b></h2>
        <p>C'est à toi de choisir (${nameOf(side)}).<br>L'autre joueur doit <b>détourner les yeux</b> 👀</p>
        <div class="row"><button class="big-btn" id="ov-go" style="font-size:16px;padding:10px 26px">Je suis prêt(e)</button></div>`);
      $('#ov-go').onclick = () => { hideOverlay(); res(); };
    });
  }

  async function pickPhase(tk) {
    const picks = [null, null];
    if (mode === 'local') { await curtain(0); if (tk !== battleToken) return; }
    picks[0] = await chooseSkill(0, tk);
    if (tk !== battleToken) return;
    if (mode === 'ai') {
      picks[1] = E.aiChoose(state, 1, Math.random);
    } else {
      await curtain(1); if (tk !== battleToken) return;
      picks[1] = await chooseSkill(1, tk);
      if (tk !== battleToken) return;
    }
    playTurn(picks, tk);
  }

  function endScreen() {
    const w = state.winner;
    $('#panel-head').textContent = '';
    $('#cards').innerHTML = '';
    showOverlay(`
      <h2>🏆 <b class="p${w}">${playerLabel(w)}</b> gagne !</h2>
      <p>${nameOf(w)} l'emporte en ${state.turn} tours avec ${ui[w].hp} HP restants.</p>
      <div class="row">
        <button class="big-btn" id="ov-again" style="font-size:16px;padding:10px 26px">Revanche</button>
        <button class="ghost-btn" id="ov-menu">Menu</button>
      </div>`);
    $('#ov-again').onclick = startBattle;
    $('#ov-menu').onclick = () => $('#btn-quit').click();
  }

  /* Flammes ambiantes sur les persos brûlés */
  setInterval(() => {
    if (!state || $('#screen-battle').classList.contains('hidden')) return;
    [0, 1].forEach(i => {
      if (ui[i] && ui[i].status.burn && F[i]) FX.fire(F[i].x + rand(-30, 30), GROUND - rand(10, 170), { n: 2, jx: 4 });
    });
  }, 220);

  /* Outil de développement : rejoue l'animation d'un skill sans passer par le moteur (console : __game.demo(0, 2)) */
  async function demo(a, idx) {
    const d = 1 - a, u = state.units[a], sk = E.skillOf(u, idx);
    const hits = [];
    for (let i = 0; i < sk.coins; i++) hits.push({ coin: i, heads: i % 2 === 0, power: 10, dmg: 20, hpAfter: Math.max(1, ui[d].hp - 20 * (i + 1)) });
    await H.attack({ side: a, skillIdx: idx, hits, applied: (sk.hitStatus || []).map(s => ({ ...s, target: d })) });
  }

  buildTitle();
  window.__game = { get state() { return state; }, startBattle, ANIMS, demo };
})();
