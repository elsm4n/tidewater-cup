// The match simulation: ball physics, possession, tackles, goals, the clock, and the AI that
// runs every player the human is not steering. It knows nothing about the canvas; the renderer
// reads the match object it advances. All randomness comes from the match's seeded generator.
(function () {
  const C = TC.cfg;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  /** Shirt numbers by formation slot: keeper, two defenders, two midfielders, striker. */
  const SHIRT = [1, 4, 5, 8, 10, 9];

  TC.createMatch = function (seed, opts) {
    const o = opts || {};
    const m = {
      rnd: TC.rng(seed), t: 0, half: 1, clock: 0, extra: 0, golden: false,
      score: [0, 0], phase: 'kickoff', phaseT: 1.6, players: [], events: [], particles: [],
      ball: { x: C.CX, y: C.CY, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, noPick: null, noPickT: 0, target: null, lastP: null },
      stats: { shots: [0, 0], passes: [0, 0], poss: [0.001, 0.001], saves: [0, 0] },
      human: !!o.human, sel: null, charge: 0, stamina: 1,
      diff: [o.human ? C.DIFFICULTY[1] : C.DEMO, o.human ? C.DIFFICULTY[o.difficulty == null ? 1 : o.difficulty] : C.DEMO],
      chaser: [null, null], cover: [null, null], banner: null, scorer: null, shake: 0,
    };
    for (let team = 0; team < 2; team += 1) {
      C.FORMATION.forEach((f, n) => {
        const fx = team === 0 ? f.x : 1 - f.x;
        m.players.push({
          team, n, role: f.role, gk: f.role === 'G',
          home: { x: C.L + fx * (C.R - C.L), y: C.T + f.y * (C.B - C.T) },
          x: 0, y: 0, vx: 0, vy: 0, dir: team === 0 ? 0 : Math.PI, r: 13, anim: 0,
          kickCd: 0, stun: 0, tackleCd: 0, protect: 0, decide: 0, hold: 0,
        });
      });
    }
    kickoff(m, 0);
    return m;
  };

  function kickoff(m, team) {
    const b = m.ball;
    for (const p of m.players) {
      const sgn = p.team === 0 ? 1 : -1;
      // Everyone starts in their own half.
      p.x = sgn > 0 ? Math.min(p.home.x, C.CX - 60) : Math.max(p.home.x, C.CX + 60);
      p.y = p.home.y; p.vx = 0; p.vy = 0; p.dir = sgn > 0 ? 0 : Math.PI;
      p.stun = 0; p.kickCd = 0; p.hold = 0; p.decide = 0.5;
      if (p.role === 'F' && p.team === team) { p.x = C.CX - sgn * 18; p.y = C.CY; }
    }
    b.x = C.CX; b.y = C.CY; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.owner = null; b.target = null; b.noPick = null;
    m.phase = 'kickoff'; m.phaseT = 1.6; m.charge = 0;
  }

  function kick(m, p, ang, power, loft) {
    const b = m.ball;
    b.owner = null; b.vx = Math.cos(ang) * power; b.vy = Math.sin(ang) * power; b.vz = loft || 0;
    b.noPick = p; b.noPickT = 0.3; b.lastP = p; b.target = null;
    p.kickCd = 0.35; p.dir = ang;
    m.events.push({ type: 'kick', power });
    puff(m, b.x, b.y, 4, '#cfeec0');
  }

  function puff(m, x, y, n, color) {
    for (let i = 0; i < n; i += 1) {
      const a = m.rnd() * 6.283, s = 30 + m.rnd() * 70;
      m.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + m.rnd() * 0.3, max: 0.65, color, size: 2 + m.rnd() * 3, g: 0 });
    }
  }

  function confetti(m, x, y, team) {
    const cols = [C.TEAMS[team].shirt, C.TEAMS[team].trim, '#ffe066', '#ffffff'];
    for (let i = 0; i < 90; i += 1) {
      const a = m.rnd() * 6.283, s = 80 + m.rnd() * 320;
      m.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: 1.2 + m.rnd() * 1.2, max: 2.4, color: cols[i % 4], size: 3 + m.rnd() * 4, g: 260 });
    }
  }

  function nearestOpp(m, p) {
    let best = null, bd = 1e9;
    for (const q of m.players) {
      if (q.team === p.team) continue;
      const d = dist(p, q);
      if (d < bd) { bd = d; best = q; }
    }
    return { q: best, d: bd };
  }

  /** True when an opponent stands within `width` of the straight line from a to b. */
  function laneBlocked(m, a, b, team, width) {
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1;
    for (const q of m.players) {
      if (q.team === team) continue;
      const t = clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / len2, 0, 1);
      if (Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y) < width) return true;
    }
    return false;
  }

  function bestPass(m, p, any) {
    const sgn = p.team === 0 ? 1 : -1;
    let best = null, bs = any ? -1e9 : 40;
    for (const t of m.players) {
      if (t.team !== p.team || t === p || t.gk) continue;
      const dd = dist(p, t);
      if (dd < 70 || dd > 540) continue;
      const s = (t.x - p.x) * sgn * 0.6 + Math.min(nearestOpp(m, t).d, 150) * 1.2 - (laneBlocked(m, p, t, p.team, 26) ? 250 : 0) - dd * 0.1;
      if (s > bs) { bs = s; best = t; }
    }
    return best;
  }

  function passTo(m, p, t) {
    const dd = dist(p, t);
    const ang = Math.atan2(t.y + t.vy * 0.35 - p.y, t.x + t.vx * 0.35 - p.x);
    kick(m, p, ang, clamp(dd * 1.5 + 230, 330, 640), dd > 340 ? 90 : 0);
    m.ball.target = t;
    m.stats.passes[p.team] += 1;
    if (m.human && p.team === 0) m.sel = t;
  }

  function shoot(m, p, ang, power, loft) {
    kick(m, p, ang, power, loft);
    m.stats.shots[p.team] += 1;
    m.events.push({ type: 'shot' });
  }

  function aiShoot(m, p) {
    const D = m.diff[p.team], gx = p.team === 0 ? C.R : C.L;
    const keeper = m.players.find((q) => q.gk && q.team !== p.team);
    let ty = keeper.y > C.CY ? C.CY - C.GH + 16 : C.CY + C.GH - 16;
    ty += (m.rnd() - 0.5) * D.err * 2;
    shoot(m, p, Math.atan2(ty - p.y, gx - p.x), 630 + m.rnd() * 70, m.rnd() < 0.3 ? 120 : 40);
  }

  // ---- AI: where a player wants to go this step (and, for the carrier, what to do with the ball) ----

  function carrier(m, p, dt) {
    const sgn = p.team === 0 ? 1 : -1, gx = p.team === 0 ? C.R : C.L, D = m.diff[p.team];
    const d = Math.hypot(gx - p.x, C.CY - p.y), near = nearestOpp(m, p);
    p.decide -= dt;
    if (p.decide <= 0) {
      p.decide = 0.18 + m.rnd() * 0.15;
      if (d < D.range && (d < 210 || near.d < 50 || m.rnd() < 0.5) && !laneBlocked(m, p, { x: gx, y: C.CY }, p.team, 14)) {
        aiShoot(m, p);
        return { x: p.x, y: p.y };
      }
      if (near.d < 62 || m.rnd() < 0.1) {
        const t = bestPass(m, p, false);
        if (t) { passTo(m, p, t); return { x: p.x, y: p.y }; }
      }
    }
    // Dribble at goal, drifting toward the middle and bending away from defenders in the way.
    let dx = gx - sgn * 40 - p.x, dy = C.CY + (p.y - C.CY) * 0.5 - p.y;
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    for (const q of m.players) {
      if (q.team === p.team) continue;
      const qd = dist(p, q);
      if (qd < 95 && (q.x - p.x) * sgn > -10) {
        const push = (95 - qd) / 95;
        dx += ((p.x - q.x) / qd) * push * 0.6; dy += ((p.y - q.y) / qd) * push * 1.5;
      }
    }
    return { x: p.x + dx * 80, y: p.y + dy * 80, sprint: near.d < 120 };
  }

  function keeperAI(m, p, dt) {
    const b = m.ball, sgn = p.team === 0 ? 1 : -1, ogx = p.team === 0 ? C.L : C.R;
    if (b.owner === p) {
      p.hold += dt;
      if (p.hold > 0.6) {
        const t = bestPass(m, p, true);
        if (t) passTo(m, p, t); else kick(m, p, sgn > 0 ? 0 : Math.PI, 580, 170);
        p.hold = 0;
      }
      return { x: ogx + sgn * 34, y: p.y };
    }
    p.hold = 0;
    const sp = Math.hypot(b.vx, b.vy);
    if (!b.owner && dist(p, b) < 140 && Math.abs(b.x - ogx) < 190 && sp < 260) return { x: b.x, y: b.y, sprint: true };
    let ty = C.CY + (b.y - C.CY) * 0.55, dive = false;
    if (!b.owner && b.vx * sgn < -60) {
      const tt = (ogx + sgn * 20 - b.x) / b.vx;
      if (tt > 0 && tt < 1.6) { ty = b.y + b.vy * tt; dive = sp > 320; }
    }
    return { x: ogx + sgn * 20, y: clamp(ty, C.CY - C.GH + 8, C.CY + C.GH - 8), sprint: dive, keeper: true };
  }

  function think(m, p, dt) {
    const b = m.ball, sgn = p.team === 0 ? 1 : -1, own = b.owner;
    if (p.gk) return keeperAI(m, p, dt);
    if (own === p) return carrier(m, p, dt);
    const teamHas = own && own.team === p.team;
    if (!own && b.target === p) return { x: b.x + b.vx * 0.15, y: b.y + b.vy * 0.15, sprint: true };
    if (!teamHas && m.chaser[p.team] === p && !(b.target && b.target.team === p.team && !own)) {
      const lead = own ? 0.1 : 0.22;
      return { x: b.x + b.vx * lead, y: b.y + b.vy * lead, sprint: true };
    }
    let tx, ty;
    if (teamHas) {
      tx = p.home.x + (b.x - C.CX) * 0.5 + sgn * 110; ty = p.home.y + (b.y - C.CY) * 0.15;
      if (p.role === 'F') {
        // The striker keeps making runs across the box to stay open.
        // He stays on the far side of the box from the carrier, so a square pass is always on.
        const side = own.y > C.CY ? -1 : 1;
        tx = (p.team === 0 ? C.R : C.L) - sgn * (150 + 50 * Math.sin(m.t * 0.9 + p.team));
        ty = C.CY + side * (70 + 50 * Math.sin(m.t * 0.6 + p.team * 2));
      }
    } else if (own && m.cover[p.team] === p) {
      tx = b.x - sgn * 75; ty = b.y + (C.CY - b.y) * 0.35;
    } else {
      tx = p.home.x + (b.x - C.CX) * 0.45 - sgn * 30; ty = p.home.y + (b.y - C.CY) * 0.3;
    }
    return { x: clamp(tx, C.L + 24, C.R - 24), y: clamp(ty, C.T + 24, C.B - 24) };
  }

  // ---- the human's selected player ----

  function humanPassTarget(m, p, inp) {
    const ang = inp.mx || inp.my ? Math.atan2(inp.my, inp.mx) : p.dir;
    let best = null, bs = -1e9;
    for (const t of m.players) {
      if (t.team !== p.team || t === p) continue;
      const dd = dist(p, t);
      if (dd < 40) continue;
      const a = Math.atan2(t.y - p.y, t.x - p.x);
      const s = Math.cos(a - ang) * 300 - dd * 0.25 - (t.gk ? 120 : 0);
      if (s > bs) { bs = s; best = t; }
    }
    return best;
  }

  function humanShot(m, p, inp) {
    const gx = C.R, c = m.charge;
    let ang = p.dir;
    if (inp.aim) ang = Math.atan2(inp.aim.y - p.y, inp.aim.x - p.x);
    else if (Math.cos(ang) > 0.35 && gx - p.x < 520) {
      // Aim assist for keyboard shots: keep a shot that is roughly on goal inside the posts.
      const projected = p.y + Math.tan(ang) * (gx - p.x);
      ang = Math.atan2(clamp(projected, C.CY - C.GH + 14, C.CY + C.GH - 14) - p.y, gx - p.x);
    }
    shoot(m, p, ang, 500 + c * 230, c > 0.75 ? 130 : 30);
  }

  function pickSelected(m, skip) {
    let best = null, bd = 1e9;
    for (const p of m.players) {
      if (p.team !== 0 || p.gk || p === skip) continue;
      const d = dist(p, m.ball);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ---- one fixed step ----

  TC.step = function (m, dt, inp) {
    const b = m.ball;
    m.events.length = 0; m.t += dt; m.shake = Math.max(0, m.shake - dt);
    for (let i = m.particles.length - 1; i >= 0; i -= 1) {
      const q = m.particles[i];
      q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; q.vx *= 0.97; q.vy *= 0.97;
      if (q.life <= 0) m.particles.splice(i, 1);
    }
    if (m.banner) { m.banner.t -= dt; if (m.banner.t <= 0) m.banner = null; }

    if (m.phase === 'full') return;
    if (m.phase === 'kickoff') {
      m.phaseT -= dt;
      if (m.human) m.sel = pickSelected(m, null);
      if (m.phaseT <= 0) { m.phase = 'play'; m.events.push({ type: 'whistle' }); }
      return;
    }
    if (m.phase === 'halftime') {
      m.phaseT -= dt;
      if (m.phaseT <= 0) { m.half = 2; m.clock = 0; kickoff(m, 1); }
      return;
    }
    if (m.phase === 'goal') {
      m.phaseT -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.9; b.vy *= 0.9; b.z = Math.max(0, b.z + b.vz * dt); b.vz -= 600 * dt;
      b.x = clamp(b.x, C.L - C.GD + 6, C.R + C.GD - 6); b.y = clamp(b.y, C.CY - C.GH + 6, C.CY + C.GH - 6);
      for (const p of m.players) { p.vx *= 0.92; p.vy *= 0.92; p.x += p.vx * dt; p.y += p.vy * dt; if (p.team === m.scorer) p.anim += dt * 14; }
      if (m.phaseT <= 0) {
        if (m.golden) { m.phase = 'full'; m.events.push({ type: 'whistle', long: true }); } else kickoff(m, 1 - m.scorer);
      }
      return;
    }

    // ---- open play ----
    if (m.golden) {
      m.extra -= dt;
      if (m.extra <= 0) { m.phase = 'full'; m.events.push({ type: 'whistle', long: true }); return; }
    } else {
      m.clock += dt;
      if (m.clock >= C.HALF) {
        m.clock = C.HALF;
        if (m.half === 1) { m.phase = 'halftime'; m.phaseT = 2.6; m.banner = { text: 'HALF TIME', sub: m.score[0] + ' - ' + m.score[1], t: 2.6 }; m.events.push({ type: 'whistle', long: true }); return; }
        if (m.score[0] === m.score[1]) { m.golden = true; m.extra = C.GOLDEN; m.banner = { text: 'GOLDEN GOAL', sub: 'next goal wins', t: 2.2 }; m.events.push({ type: 'whistle' }); } else { m.phase = 'full'; m.events.push({ type: 'whistle', long: true }); return; }
      }
    }
    if (b.owner) m.stats.poss[b.owner.team] += dt;

    // Who presses the ball and who covers behind, for each side.
    for (let team = 0; team < 2; team += 1) {
      let a = null, ad = 1e9, c = null, cd = 1e9;
      for (const p of m.players) {
        if (p.team !== team || p.gk || p.stun > 0) continue;
        const d = Math.hypot(b.x + b.vx * 0.2 - p.x, b.y + b.vy * 0.2 - p.y);
        if (d < ad) { c = a; cd = ad; a = p; ad = d; } else if (d < cd) { c = p; cd = d; }
      }
      m.chaser[team] = a; m.cover[team] = c;
    }

    if (m.human) {
      if (b.owner && b.owner.team === 0) m.sel = b.owner;
      else if (!m.sel || m.sel.gk) m.sel = pickSelected(m, null);
      else if (inp.pass || inp.sw) { const n = pickSelected(m, null); m.sel = n === m.sel ? pickSelected(m, m.sel) || n : n; }
    }

    for (const p of m.players) {
      p.kickCd -= dt; p.stun -= dt; p.tackleCd -= dt; p.protect -= dt;
      let ax = 0, ay = 0, top = C.RUN;
      const isHuman = m.human && p === m.sel;
      if (p.stun > 0) {
        top = 0;
      } else if (isHuman) {
        ax = inp.mx; ay = inp.my;
        const l = Math.hypot(ax, ay); if (l > 1) { ax /= l; ay /= l; }
        if (inp.sprint && l > 0 && m.stamina > 0.05) { top = C.SPRINT; m.stamina = Math.max(0, m.stamina - dt * 0.3); } else m.stamina = Math.min(1, m.stamina + dt * 0.18);
        if (b.owner === p) {
          if (inp.shootHeld) m.charge = Math.min(1, m.charge + dt * 1.5);
          if (inp.shootRel) { humanShot(m, p, inp); m.charge = 0; } else if (inp.pass) { const t = humanPassTarget(m, p, inp); if (t) passTo(m, p, t); }
        } else m.charge = 0;
      } else {
        const g = think(m, p, dt);
        const dx = g.x - p.x, dy = g.y - p.y, l = Math.hypot(dx, dy);
        if (l > 5) { ax = dx / l; ay = dy / l; if (l < 30) { ax *= l / 30; ay *= l / 30; } }
        const D = m.diff[p.team];
        top = g.keeper ? (g.sprint ? D.gk * 1.45 : D.gk) : (g.sprint ? 208 : C.RUN) * D.speed;
      }
      if (b.owner === p && !p.gk) top *= 0.93;
      const k = Math.min(1, dt * 9);
      p.vx += (ax * top - p.vx) * k; p.vy += (ay * top - p.vy) * k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const sp = Math.hypot(p.vx, p.vy);
      p.anim += sp * dt * 0.09;
      if (sp > 25 && p.kickCd <= 0.15) {
        let da = Math.atan2(p.vy, p.vx) - p.dir;
        while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832;
        p.dir += da * Math.min(1, dt * 12);
      }
      p.x = clamp(p.x, C.L + 8, C.R - 8); p.y = clamp(p.y, C.T + 8, C.B - 8);
    }

    // Players do not stand on top of each other.
    for (let i = 0; i < m.players.length; i += 1) {
      for (let j = i + 1; j < m.players.length; j += 1) {
        const p = m.players[i], q = m.players[j];
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01;
        if (d < 24) { const push = (24 - d) / 2; p.x -= (dx / d) * push; p.y -= (dy / d) * push; q.x += (dx / d) * push; q.y += (dy / d) * push; }
      }
    }

    // ---- the ball ----
    b.noPickT -= dt;
    if (b.owner) {
      const o = b.owner;
      b.x = clamp(o.x + Math.cos(o.dir) * 16, C.L + 2, C.R - 2); b.y = clamp(o.y + Math.sin(o.dir) * 16, C.T + 2, C.B - 2);
      b.z = 0; b.vx = o.vx; b.vy = o.vy; b.vz = 0; b.spin += Math.hypot(o.vx, o.vy) * dt * 0.05; b.lastP = o;
      // Tackles: an opponent who reaches the ball may win it.
      if (o.protect <= 0) {
        for (const q of m.players) {
          if (q.team === o.team || q.stun > 0 || q.tackleCd > 0) continue;
          if (Math.hypot(q.x - b.x, q.y - b.y) < 17) {
            q.tackleCd = 0.8;
            const chance = o.gk ? 0 : m.human && q === m.sel ? 0.72 : m.diff[q.team].tackle;
            if (m.rnd() < chance) {
              o.stun = 0.45; b.owner = q; q.protect = 0.6; q.decide = 0.25;
              m.events.push({ type: 'tackle' }); puff(m, b.x, b.y, 6, '#d7f2c9');
              break;
            }
          }
        }
      }
    } else {
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const sp = Math.hypot(b.vx, b.vy);
      b.spin += sp * dt * 0.05;
      if (b.z > 0) { b.vz -= 620 * dt; b.vx *= 1 - 0.25 * dt; b.vy *= 1 - 0.25 * dt; } else {
        b.z = 0;
        if (b.vz < -70) { b.vz = -b.vz * 0.45; m.events.push({ type: 'bounce' }); } else b.vz = 0;
        b.vx *= 1 - 1.15 * dt; b.vy *= 1 - 1.15 * dt;
      }
      if (b.y < C.T) { b.y = C.T; b.vy = Math.abs(b.vy) * 0.72; m.events.push({ type: 'bounce' }); }
      if (b.y > C.B) { b.y = C.B; b.vy = -Math.abs(b.vy) * 0.72; m.events.push({ type: 'bounce' }); }
      const inMouth = Math.abs(b.y - C.CY) < C.GH - 3 && b.z < C.BAR;
      if (b.x < C.L || b.x > C.R) {
        const left = b.x < C.L;
        if (inMouth) {
          if (b.x < C.L - 9 || b.x > C.R + 9) { scoreGoal(m, left ? 1 : 0); return; }
        } else {
          b.x = left ? C.L : C.R; b.vx = (left ? 1 : -1) * Math.abs(b.vx) * 0.7;
          m.events.push({ type: 'bounce' });
          if (Math.abs(b.y - C.CY) < C.GH + 12 && sp > 300) { m.events.push({ type: 'post' }); m.shake = 0.15; }
        }
      }
      // First player to reach a loose ball controls it; a keeper facing a hard shot may only parry.
      if (b.z < 20) {
        let got = null, gd = 1e9;
        for (const p of m.players) {
          if (p.stun > 0 || p.kickCd > 0 || (b.noPick === p && b.noPickT > 0)) continue;
          const d = dist(p, b), reach = p.r + (p.gk ? 13 : 9);
          if (d < reach && d < gd) { gd = d; got = p; }
        }
        if (got) {
          const shotAt = b.lastP && b.lastP.team !== got.team && sp > 380;
          if (got.gk && shotAt) {
            m.stats.saves[got.team] += 1; m.events.push({ type: 'save' }); puff(m, b.x, b.y, 8, '#ffffff');
            if (m.rnd() < 0.45) {
              // Parried back into play.
              const sgn = got.team === 0 ? 1 : -1, a = (m.rnd() - 0.5) * 2.2;
              b.vx = sgn * Math.cos(a) * 260; b.vy = Math.sin(a) * 260; b.vz = 120; b.noPick = got; b.noPickT = 0.4; b.lastP = got;
              got.kickCd = 0.3; got = null;
            }
          }
          if (got) { b.owner = got; got.protect = 0.5; got.decide = 0.2 + m.rnd() * 0.2; got.hold = 0; b.target = null; }
        }
      }
    }
  };

  function scoreGoal(m, team) {
    const b = m.ball;
    m.score[team] += 1; m.scorer = team; m.phase = 'goal'; m.phaseT = 2.8; m.shake = 0.4; m.charge = 0;
    // Credit the scorer by shirt number; a ball last touched by the conceding side is an own goal.
    const by = b.lastP;
    const credit = !by ? '' : by.team === team ? '  ·  No. ' + SHIRT[by.n] : '  ·  own goal';
    m.banner = { text: 'GOAL!', sub: C.TEAMS[team].name + credit, t: 2.8, team };
    m.events.push({ type: 'goal', team });
    confetti(m, b.x, b.y, team);
    b.vx *= 0.5; b.vy *= 0.5;
  }
})();
