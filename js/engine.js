/* ==========================================================
   ENGINE — logique de combat pure (aucun DOM), style Limbus.
   Utilisable dans le navigateur (window.Engine) et sous Node.
   ========================================================== */
(function (root) {
  'use strict';

  const HP_BAR_SCALE = 300;      // les barres de vie sont dessinées sur 300 HP max (futurs tanks)
  const ENERGY_MAX = 6;
  const ENERGY_START = 2;
  const ENERGY_PER_TURN = 1;
  const BURN_POT_MAX = 12;
  const WEAK_MULT = 0.75;        // un perso affaibli inflige 30 % de dégâts en moins
  const TIRED_POWER_MULT = 0.7;

  /* ---------- Données des personnages ----------
     base       : puissance de base de la pièce
     coinPower  : bonus de puissance par pièce "face" (cumulé)
     dmgMul     : multiplicateur puissance -> dégâts
     Pour ajouter un perso : copier un bloc, ajuster, et déclarer l'anim dans game.js */
  const CHARACTERS = {
    megumin: {
      id: 'megumin',
      name: 'Megumin',
      origin: 'KonoSuba',
      hp: 185,
      color: '#e0463c',
      skills: [
        { id: 'staff', name: 'Coup de bâton', cost: 0, coins: 2, base: 6, coinPower: 3, dmgMul: 1.6,
          desc: 'Deux coups de bâton rapides.' },
        { id: 'potion', name: 'Potion ardente', cost: 2, coins: 2, base: 7, coinPower: 3, dmgMul: 1.7,
          hitStatus: [{ target: 'enemy', type: 'burn', pot: 3, dur: 3 }],
          desc: 'Une fiole rouge explose en cercle de feu. Inflige Brûlure.' },
        { id: 'explosion', name: 'EXPLOSION !', cost: 4, coins: 1, base: 24, coinPower: 16, dmgMul: 2.6,
          hitStatus: [{ target: 'enemy', type: 'burn', pot: 5, dur: 3 }],
          selfStatus: [{ type: 'tired', dur: 1 }],
          desc: 'Une seule pièce, mais colossale. Inflige Brûlure forte. Megumin est épuisée au tour suivant.' }
      ]
    },
    lapis: {
      id: 'lapis',
      name: 'Lapis Lazuli',
      origin: 'Steven Universe',
      hp: 220,
      color: '#2d9cf0',
      skills: [
        { id: 'ball', name: "Boule d'eau", cost: 0, coins: 2, base: 6, coinPower: 3, dmgMul: 1.45,
          desc: "Deux boules d'eau qui éclaboussent au contact." },
        { id: 'garnet', name: 'Grenat !', cost: 2, coins: 2, base: 7, coinPower: 3, dmgMul: 1.6,
          hitStatus: [{ target: 'enemy', type: 'weak', dur: 2 }],
          desc: "Grenat apparaît, frappe l'ennemi puis disparaît. Inflige Faiblesse." },
        { id: 'laser', name: "Rayon d'eau", cost: 4, coins: 3, base: 9, coinPower: 8, dmgMul: 1.6,
          hitStatus: [{ target: 'enemy', type: 'weak', dur: 3 }],
          desc: "Un laser d'eau gigantesque, trois impacts. Inflige Faiblesse prolongée." }
      ]
    }
  };

  /* ---------- RNG ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- État ---------- */
  function createUnit(charId) {
    const c = CHARACTERS[charId];
    return {
      charId,
      hp: c.hp,
      maxHp: c.hp,
      energy: ENERGY_START,
      status: { burn: null, weak: null, tired: null }
    };
  }

  function createState(charIdA, charIdB) {
    return { turn: 1, units: [createUnit(charIdA), createUnit(charIdB)], over: false, winner: null };
  }

  function skillOf(unit, idx) { return CHARACTERS[unit.charId].skills[idx]; }

  function canUse(unit, idx) {
    const s = skillOf(unit, idx);
    if (unit.energy < s.cost) return { ok: false, reason: 'Énergie insuffisante' };
    if (unit.status.tired && s.cost >= 4) return { ok: false, reason: 'Épuisée !' };
    return { ok: true };
  }

  function basePowerOf(unit, skill) {
    return Math.round(skill.base * (unit.status.tired ? TIRED_POWER_MULT : 1) * 10) / 10;
  }

  function flip(rng) { return rng() < 0.5; }

  function addStatus(unit, st) {
    if (st.type === 'burn') {
      const cur = unit.status.burn;
      unit.status.burn = {
        pot: Math.min(BURN_POT_MAX, (cur ? cur.pot : 0) + st.pot),
        dur: Math.max(cur ? cur.dur : 0, st.dur)
      };
    } else if (st.type === 'weak') {
      unit.status.weak = { dur: Math.max(unit.status.weak ? unit.status.weak.dur : 0, st.dur), fresh: true };
    } else if (st.type === 'tired') {
      unit.status.tired = { dur: st.dur, fresh: true };
    }
  }

  /* ---------- Résolution d'un tour ----------
     choices = [idxJ1, idxJ2]. Retourne la liste d'évènements à rejouer côté UI. */
  function resolveTurn(state, choices, rng) {
    const ev = [];
    const U = state.units;
    const sk = [skillOf(U[0], choices[0]), skillOf(U[1], choices[1])];

    ev.push({ type: 'turn_start', turn: state.turn });

    // coût en énergie (dépensé même si le skill est annulé)
    for (let i = 0; i < 2; i++) U[i].energy -= sk[i].cost;
    ev.push({ type: 'reveal', choices: [choices[0], choices[1]], energy: [U[0].energy, U[1].energy] });

    // --- Clash ---
    const coins = [sk[0].coins, sk[1].coins];
    let guard = 0, winner = null;
    while (coins[0] > 0 && coins[1] > 0 && guard++ < 50) {
      const rolls = [0, 1].map(i => {
        const flips = [];
        for (let k = 0; k < coins[i]; k++) flips.push(flip(rng));
        const heads = flips.filter(Boolean).length;
        const power = Math.round((basePowerOf(U[i], sk[i]) + sk[i].coinPower * heads) * 10) / 10;
        return { flips, heads, power };
      });
      let rw = null;
      if (rolls[0].power > rolls[1].power) rw = 0;
      else if (rolls[1].power > rolls[0].power) rw = 1;
      if (rw !== null) coins[1 - rw]--;
      ev.push({ type: 'clash_round', rolls, roundWinner: rw, coinsAfter: [coins[0], coins[1]] });
    }
    winner = coins[0] > 0 ? 0 : 1;
    if (coins[0] > 0 && coins[1] > 0) winner = null;
    ev.push({ type: 'clash_end', winner, coins: [coins[0], coins[1]] });

    // --- Attaque du vainqueur ---
    if (winner !== null) {
      const a = winner, d = 1 - winner;
      const skill = sk[a];
      const hits = [];
      let heads = 0;
      let landed = false;
      for (let k = 0; k < coins[a]; k++) {
        if (state.over) break;
        const h = flip(rng);
        if (h) heads++;
        const power = basePowerOf(U[a], skill) + skill.coinPower * heads;
        let dmg = power * skill.dmgMul * (U[a].status.weak ? WEAK_MULT : 1);
        dmg = Math.max(1, Math.round(dmg));
        U[d].hp = Math.max(0, U[d].hp - dmg);
        landed = true;
        hits.push({ coin: k, heads: h, power: Math.round(power * 10) / 10, dmg, hpAfter: U[d].hp });
        if (U[d].hp <= 0) { state.over = true; state.winner = a; break; }
      }
      const applied = [];
      if (landed && !state.over) {
        (skill.hitStatus || []).forEach(st => {
          const tgt = st.target === 'enemy' ? d : a;
          addStatus(U[tgt], st);
          applied.push({ ...st, target: tgt });
        });
      }
      if (landed) {
        (skill.selfStatus || []).forEach(st => {
          addStatus(U[a], st);
          applied.push({ ...st, target: a });
        });
      }
      ev.push({ type: 'attack', side: a, skillIdx: choices[a], hits, applied, hpAfter: [U[0].hp, U[1].hp] });
      if (state.over) ev.push({ type: 'ko', side: d });
    }

    // --- Fin de tour : brûlures, durées ---
    if (!state.over) {
      for (let i = 0; i < 2; i++) {
        const b = U[i].status.burn;
        if (b) {
          U[i].hp = Math.max(0, U[i].hp - b.pot);
          ev.push({ type: 'dot', side: i, kind: 'burn', dmg: b.pot, hpAfter: U[i].hp });
          b.dur--;
          if (b.dur <= 0) U[i].status.burn = null;
          if (U[i].hp <= 0) { state.over = true; state.winner = 1 - i; ev.push({ type: 'ko', side: i }); break; }
        }
      }
    }
    if (!state.over) {
      for (let i = 0; i < 2; i++) {
        ['weak', 'tired'].forEach(k => {
          const s = U[i].status[k];
          if (!s) return;
          if (s.fresh) { s.fresh = false; return; }   // appliqué ce tour : ne compte pas encore
          s.dur--;
          if (s.dur <= 0) U[i].status[k] = null;
        });
        U[i].energy = Math.min(ENERGY_MAX, U[i].energy + ENERGY_PER_TURN);
      }
      state.turn++;
    }
    ev.push({
      type: 'turn_end',
      energy: [U[0].energy, U[1].energy],
      status: [snapStatus(U[0]), snapStatus(U[1])],
      hp: [U[0].hp, U[1].hp]
    });
    return ev;
  }

  function snapStatus(u) {
    return {
      burn: u.status.burn ? { ...u.status.burn } : null,
      weak: u.status.weak ? { ...u.status.weak } : null,
      tired: u.status.tired ? { ...u.status.tired } : null
    };
  }

  /* ---------- IA simple (mode solo) ---------- */
  function aiChoose(state, side, rng) {
    const u = state.units[side];
    const opts = [0, 1, 2].filter(i => canUse(u, i).ok);
    // pondération : préfère dépenser quand c'est possible, avec de l'imprévisibilité
    const w = opts.map(i => (i === 2 ? 3 : i === 1 ? 2 : 1.2));
    let r = rng() * w.reduce((a, b) => a + b, 0);
    for (let k = 0; k < opts.length; k++) { r -= w[k]; if (r <= 0) return opts[k]; }
    return opts[0];
  }

  const Engine = {
    CHARACTERS, HP_BAR_SCALE, ENERGY_MAX, WEAK_MULT,
    createState, resolveTurn, canUse, aiChoose, mulberry32, skillOf, basePowerOf, snapStatus
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
