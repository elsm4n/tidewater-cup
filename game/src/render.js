// Drawing only: the pitch is painted once to an offscreen canvas, then each frame adds shadows,
// players, the ball, particles, the scoreboard and whichever overlay the current screen needs.
(function () {
  const C = TC.cfg;

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function paintPitch() {
    const cv = document.createElement('canvas'); cv.width = C.W; cv.height = C.H;
    const g = cv.getContext('2d'), rnd = TC.rng(7);
    g.fillStyle = '#0c1622'; g.fillRect(0, 0, C.W, C.H);
    // Stands: rows of supporters as coloured dots, in both clubs' colours.
    const cols = ['#29b6f6', '#ff7043', '#f5f5f5', '#ffd54f', '#37474f', '#90a4ae'];
    for (const [y0, y1] of [[66, 84], [690, 718]]) {
      g.fillStyle = '#16222f'; g.fillRect(0, y0 - 2, C.W, y1 - y0 + 4);
      for (let y = y0 + 3; y < y1; y += 7) for (let x = 6 + ((y / 7) % 2) * 4; x < C.W; x += 9) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.globalAlpha = 0.55 + rnd() * 0.4;
        g.beginPath(); g.arc(x, y, 2.6, 0, 6.3); g.fill();
      }
    }
    g.globalAlpha = 1;
    // Apron and boards.
    g.fillStyle = '#1f6f3a'; g.fillRect(C.L - 40, C.T - 10, C.R - C.L + 80, C.B - C.T + 20);
    const words = ['TIDEWATER CUP', 'HARBOR KITES', 'PLAY FAIR', 'EMBER FOXES', 'SIX A SIDE', 'TIDEWATER CUP'];
    const bw = (C.R - C.L + 80) / words.length;
    words.forEach((w, i) => {
      g.fillStyle = i % 2 ? '#13304a' : '#3b1d12'; g.fillRect(C.L - 40 + i * bw, C.T - 12, bw - 3, 9);
      g.fillStyle = i % 2 ? '#7fd4ff' : '#ffb199'; g.font = 'bold 8px ' + C.FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(w, C.L - 40 + i * bw + bw / 2, C.T - 7);
    });
    // Mown stripes.
    const n = 12, sw = (C.R - C.L) / n;
    for (let i = 0; i < n; i += 1) { g.fillStyle = i % 2 ? '#2f9e52' : '#2a9049'; g.fillRect(C.L + i * sw, C.T, sw + 1, C.B - C.T); }
    const shade = g.createRadialGradient(C.CX, C.CY, 120, C.CX, C.CY, 760);
    shade.addColorStop(0, 'rgba(255,255,255,0.07)'); shade.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = shade; g.fillRect(C.L, C.T, C.R - C.L, C.B - C.T);
    // Markings.
    g.strokeStyle = 'rgba(255,255,255,0.88)'; g.lineWidth = 3; g.lineJoin = 'round';
    g.strokeRect(C.L, C.T, C.R - C.L, C.B - C.T);
    g.beginPath(); g.moveTo(C.CX, C.T); g.lineTo(C.CX, C.B); g.stroke();
    g.beginPath(); g.arc(C.CX, C.CY, 80, 0, 6.3); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(C.CX, C.CY, 5, 0, 6.3); g.fill();
    for (const s of [1, -1]) {
      const gx = s > 0 ? C.L : C.R;
      g.strokeRect(s > 0 ? gx : gx - 160, C.CY - 170, 160, 340);
      g.strokeRect(s > 0 ? gx : gx - 58, C.CY - 100, 58, 200);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(gx + s * 112, C.CY, 5, 0, 6.3); g.fill();
      g.beginPath(); g.arc(gx + s * 112, C.CY, 76, s > 0 ? -0.89 : Math.PI - 0.89, s > 0 ? 0.89 : Math.PI + 0.89); g.stroke();
      for (const cy of [C.T, C.B]) { g.beginPath(); g.arc(gx, cy, 16, 0, 6.3); g.save(); g.beginPath(); g.rect(C.L, C.T, C.R - C.L, C.B - C.T); g.clip(); g.beginPath(); g.arc(gx, cy, 16, 0, 6.3); g.stroke(); g.restore(); }
      // Goal: frame and net.
      const x0 = s > 0 ? gx - C.GD : gx;
      g.fillStyle = 'rgba(10,20,30,0.55)'; g.fillRect(x0, C.CY - C.GH, C.GD, C.GH * 2);
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
      for (let x = x0; x <= x0 + C.GD; x += 6) { g.beginPath(); g.moveTo(x, C.CY - C.GH); g.lineTo(x, C.CY + C.GH); g.stroke(); }
      for (let y = C.CY - C.GH; y <= C.CY + C.GH; y += 6) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + C.GD, y); g.stroke(); }
      g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(gx, C.CY - C.GH); g.lineTo(gx - s * C.GD, C.CY - C.GH); g.lineTo(gx - s * C.GD, C.CY + C.GH); g.lineTo(gx, C.CY + C.GH); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.88)'; g.lineWidth = 3;
    }
    return cv;
  }

  function drawPlayer(g, p, m) {
    const T = C.TEAMS[p.team], sel = m.sel === p;
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(p.x + 3, p.y + 6, 13, 8, 0, 0, 6.3); g.fill();
    if (sel) {
      const pulse = 19 + Math.sin(m.t * 7) * 1.5;
      g.strokeStyle = '#fff36b'; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, pulse, 0, 6.3); g.stroke();
      g.fillStyle = '#fff36b'; g.beginPath(); g.moveTo(p.x, p.y - 26); g.lineTo(p.x - 7, p.y - 37); g.lineTo(p.x + 7, p.y - 37); g.closePath(); g.fill();
    }
    g.save(); g.translate(p.x, p.y); g.rotate(p.dir);
    // Boots swing as the player runs.
    const sw = Math.sin(p.anim) * 7;
    g.fillStyle = '#1b1b1f';
    g.beginPath(); g.ellipse(sw, -7, 6, 4, 0, 0, 6.3); g.fill();
    g.beginPath(); g.ellipse(-sw, 7, 6, 4, 0, 0, 6.3); g.fill();
    if (p.stun > 0) g.rotate(Math.sin(m.t * 30) * 0.3);
    // Shirt, shoulders across the direction of travel, with the club's trim.
    g.fillStyle = p.gk ? T.keeper : T.shirt; g.strokeStyle = p.gk ? '#3a3320' : T.dark; g.lineWidth = 2;
    g.beginPath(); g.ellipse(0, 0, 9.5, 13.5, 0, 0, 6.3); g.fill(); g.stroke();
    g.strokeStyle = p.gk ? '#3a3320' : T.trim; g.lineWidth = 3; g.beginPath(); g.moveTo(-1, -11); g.lineTo(-1, 11); g.stroke();
    g.fillStyle = ['#f2c9a0', '#c98e62', '#8d5a3b', '#e8b88a', '#a86f48', '#f0d0b0'][p.n];
    g.beginPath(); g.arc(1, 0, 6.2, 0, 6.3); g.fill();
    g.fillStyle = ['#3b2a1a', '#111', '#111', '#b5651d', '#222', '#d9b36c'][p.n];
    g.beginPath(); g.arc(-0.5, 0, 5.4, 1.2, 5.08); g.fill();
    g.restore();
  }

  function drawBall(g, b) {
    g.fillStyle = 'rgba(0,0,0,0.33)'; g.beginPath(); g.ellipse(b.x + 2 + b.z * 0.35, b.y + 4 + b.z * 0.25, 7, 4.5, 0, 0, 6.3); g.fill();
    const r = 7 + b.z * 0.035, y = b.y - b.z * 0.55;
    g.save(); g.translate(b.x, y);
    g.fillStyle = '#fafafa'; g.strokeStyle = '#20242c'; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, r, 0, 6.3); g.fill(); g.stroke();
    g.rotate(b.spin); g.fillStyle = '#20242c';
    g.beginPath(); g.arc(0, 0, r * 0.3, 0, 6.3); g.fill();
    for (let i = 0; i < 5; i += 1) { const a = (i * 6.283) / 5; g.beginPath(); g.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.2, 0, 6.3); g.fill(); }
    g.restore();
  }

  function text(g, s, x, y, font, color, align) {
    g.font = font; g.fillStyle = color; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y);
  }

  function clockText(m) {
    if (m.golden) return 'ET ' + Math.max(0, Math.ceil(m.extra)) + 's';
    const minute = Math.min(45, Math.floor((m.clock / C.HALF) * 45)) + (m.half - 1) * 45;
    const sec = Math.floor(((m.clock / C.HALF) * 45 * 60) % 60);
    return String(minute).padStart(2, '0') + ':' + String(m.clock >= C.HALF ? 0 : sec).padStart(2, '0');
  }

  function drawHud(g, m, ui) {
    const grad = g.createLinearGradient(0, 0, 0, 62);
    grad.addColorStop(0, '#0e1b2b'); grad.addColorStop(1, '#0a121c');
    g.fillStyle = grad; g.fillRect(0, 0, C.W, 62);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 61, C.W, 1);
    // Scoreboard: club, score, clock, score, club.
    const A = C.TEAMS[0], B = C.TEAMS[1];
    roundRect(g, 330, 8, 620, 46, 10); g.fillStyle = '#152536'; g.fill();
    g.fillStyle = A.shirt; roundRect(g, 330, 8, 12, 46, 6); g.fill();
    g.fillStyle = B.shirt; roundRect(g, 938, 8, 12, 46, 6); g.fill();
    text(g, A.name, 356, 32, 'bold 20px ' + C.FONT, '#eaf6ff', 'left');
    text(g, B.name, 924, 32, 'bold 20px ' + C.FONT, '#fff0ea', 'right');
    roundRect(g, 558, 8, 60, 46, 6); g.fillStyle = '#0a121c'; g.fill();
    roundRect(g, 662, 8, 60, 46, 6); g.fill();
    text(g, String(m.score[0]), 588, 33, '34px ' + C.DISPLAY, '#ffffff');
    text(g, String(m.score[1]), 692, 33, '34px ' + C.DISPLAY, '#ffffff');
    text(g, clockText(m), 640, 25, 'bold 15px ' + C.FONT, '#ffe066');
    text(g, m.golden ? 'GOLDEN' : m.half === 1 ? '1ST' : '2ND', 640, 43, 'bold 10px ' + C.FONT, '#8fa3b8');
    // Stamina and shot power for the human side.
    if (m.human) {
      text(g, 'STAMINA', 24, 22, 'bold 10px ' + C.FONT, '#8fa3b8', 'left');
      roundRect(g, 24, 32, 130, 10, 5); g.fillStyle = '#1d2f43'; g.fill();
      roundRect(g, 24, 32, Math.max(10, 130 * m.stamina), 10, 5); g.fillStyle = m.stamina > 0.3 ? '#5be08a' : '#ff8a65'; g.fill();
      text(g, 'POWER', 176, 22, 'bold 10px ' + C.FONT, '#8fa3b8', 'left');
      roundRect(g, 176, 32, 130, 10, 5); g.fillStyle = '#1d2f43'; g.fill();
      if (m.charge > 0) { roundRect(g, 176, 32, Math.max(10, 130 * m.charge), 10, 5); g.fillStyle = m.charge > 0.75 ? '#ff5252' : '#ffe066'; g.fill(); }
      text(g, 'WASD move  ·  SPACE shoot  ·  E pass  ·  SHIFT sprint', 1256, 22, '11px ' + C.FONT, '#8fa3b8', 'right');
      text(g, ui.difficultyName + '  ·  P pause  ·  M ' + (ui.muted ? 'unmute' : 'mute'), 1256, 42, '11px ' + C.FONT, '#5f7388', 'right');
    } else {
      text(g, 'EXHIBITION', 24, 32, 'bold 12px ' + C.FONT, '#8fa3b8', 'left');
    }
  }

  function banner(g, m) {
    const bn = m.banner; if (!bn) return;
    const a = Math.min(1, bn.t * 3), col = bn.team == null ? '#ffe066' : C.TEAMS[bn.team].shirt;
    g.globalAlpha = a; g.fillStyle = 'rgba(8,14,22,0.82)'; g.fillRect(0, 300, C.W, 150);
    g.fillStyle = col; g.fillRect(0, 300, C.W, 6); g.fillRect(0, 444, C.W, 6);
    text(g, bn.text, C.CX, 362, '84px ' + C.DISPLAY, '#ffffff');
    text(g, bn.sub, C.CX, 420, 'bold 22px ' + C.FONT, col);
    g.globalAlpha = 1;
  }

  function panel(g, x, y, w, h) {
    roundRect(g, x, y, w, h, 16); g.fillStyle = 'rgba(10,18,28,0.9)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 2; g.stroke();
  }

  function titleOverlay(g, m, ui) {
    g.fillStyle = 'rgba(6,12,20,0.62)'; g.fillRect(0, 0, C.W, C.H);
    // The title sits clear of the scoreboard bar and the boards.
    text(g, 'TIDEWATER', C.CX + 4, 164, '104px ' + C.DISPLAY, 'rgba(0,0,0,0.5)');
    text(g, 'TIDEWATER', C.CX, 160, '104px ' + C.DISPLAY, '#ffffff');
    text(g, 'C U P', C.CX, 240, '56px ' + C.DISPLAY, '#ffe066');
    text(g, 'six-a-side street soccer  ·  boards are in play  ·  first to outscore the Foxes lifts the cup', C.CX, 292, '18px ' + C.FONT, '#cfe3f5');
    panel(g, 250, 326, 380, 250);
    text(g, 'CONTROLS', 274, 354, 'bold 14px ' + C.FONT, '#ffe066', 'left');
    const rows = [['WASD / Arrows', 'run'], ['Space / Left click', 'shoot (hold for power)'], ['E / Right click', 'pass  ·  switch player'], ['Shift', 'sprint'], ['Q', 'switch player'], ['P  ·  M', 'pause  ·  mute']];
    rows.forEach((r, i) => {
      text(g, r[0], 274, 388 + i * 30, 'bold 15px ' + C.FONT, '#ffffff', 'left');
      text(g, r[1], 606, 388 + i * 30, '15px ' + C.FONT, '#a9bdd0', 'right');
    });
    panel(g, 650, 326, 380, 250);
    text(g, 'OPPONENT', 674, 354, 'bold 14px ' + C.FONT, '#ffe066', 'left');
    C.DIFFICULTY.forEach((d, i) => {
      const on = i === ui.difficulty, y = 378 + i * 48;
      roundRect(g, 674, y, 332, 38, 9); g.fillStyle = on ? C.TEAMS[1].shirt : '#1a2a3c'; g.fill();
      text(g, (i + 1) + '   ' + d.name, 692, y + 20, 'bold 17px ' + C.FONT, on ? '#1a0d08' : '#cfe3f5', 'left');
      text(g, ['a relaxed kickabout', 'a fair fight', 'they do not miss'][i], 990, y + 20, '13px ' + C.FONT, on ? '#3a1a10' : '#7e93a8', 'right');
    });
    text(g, ui.best ? 'Your record:  ' + ui.best : 'You play as the Harbor Kites, in blue, attacking right', 840, 546, '13px ' + C.FONT, '#a9bdd0');
    if (Math.sin(m.t * 5) > -0.3) text(g, 'PRESS ENTER OR CLICK TO KICK OFF', C.CX, 628, 'bold 26px ' + C.FONT, '#ffffff');
  }

  function fullOverlay(g, m, ui) {
    g.fillStyle = 'rgba(6,12,20,0.72)'; g.fillRect(0, 0, C.W, C.H);
    const w = m.score[0] === m.score[1] ? -1 : m.score[0] > m.score[1] ? 0 : 1;
    text(g, 'FULL TIME', C.CX, 130, '86px ' + C.DISPLAY, '#ffffff');
    const verdict = w < 0 ? 'HONOURS EVEN' : !m.human ? C.TEAMS[w].name + ' WIN' : w === 0 ? 'YOU LIFT THE TIDEWATER CUP!' : 'THE FOXES TAKE IT. REMATCH?';
    text(g, verdict, C.CX, 200, 'bold 26px ' + C.FONT, w < 0 ? '#ffe066' : C.TEAMS[w].shirt);
    panel(g, 340, 240, 600, 300);
    text(g, C.TEAMS[0].name, 480, 280, 'bold 20px ' + C.FONT, C.TEAMS[0].shirt);
    text(g, C.TEAMS[1].name, 800, 280, 'bold 20px ' + C.FONT, C.TEAMS[1].shirt);
    text(g, m.score[0] + '  -  ' + m.score[1], C.CX, 334, '64px ' + C.DISPLAY, '#ffffff');
    const tp = m.stats.poss[0] + m.stats.poss[1], p0 = Math.round((m.stats.poss[0] / tp) * 100);
    const rows = [['SHOTS', m.stats.shots[0], m.stats.shots[1]], ['PASSES', m.stats.passes[0], m.stats.passes[1]], ['SAVES', m.stats.saves[0], m.stats.saves[1]], ['POSSESSION', p0 + '%', 100 - p0 + '%']];
    rows.forEach((r, i) => {
      const y = 396 + i * 34;
      text(g, String(r[1]), 480, y, 'bold 20px ' + C.FONT, '#ffffff');
      text(g, r[0], C.CX, y, 'bold 13px ' + C.FONT, '#8fa3b8');
      text(g, String(r[2]), 800, y, 'bold 20px ' + C.FONT, '#ffffff');
    });
    if (m.human) text(g, 'ENTER or click for a rematch   ·   ESC for the title screen', C.CX, 600, 'bold 20px ' + C.FONT, '#ffffff');
  }

  TC.createRenderer = function (canvas) {
    const g = canvas.getContext('2d'), pitch = paintPitch();
    let scale = 1, ox = 0, oy = 0;
    function resize() {
      const dpr = window.devicePixelRatio || 1, w = window.innerWidth, h = window.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      scale = Math.min(canvas.width / C.W, canvas.height / C.H);
      ox = (canvas.width - C.W * scale) / 2; oy = (canvas.height - C.H * scale) / 2;
    }
    window.addEventListener('resize', resize); resize();
    return {
      /** Window (CSS pixel) coordinates to the game's 1280x720 space. */
      toGame(cx, cy) { const dpr = window.devicePixelRatio || 1; return { x: (cx * dpr - ox) / scale, y: (cy * dpr - oy) / scale }; },
      draw(m, screen, ui) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#05090f'; g.fillRect(0, 0, canvas.width, canvas.height);
        const sh = m.shake > 0 ? m.shake * 14 : 0;
        g.setTransform(scale, 0, 0, scale, ox + Math.sin(m.t * 90) * sh, oy + Math.cos(m.t * 70) * sh);
        g.save(); g.beginPath(); g.rect(0, 0, C.W, C.H); g.clip();
        g.drawImage(pitch, 0, 0);
        // A pass or shot the human is about to make: a faint line from the ball along the facing.
        if (m.human && screen === 'play' && m.sel && m.ball.owner === m.sel && m.charge > 0) {
          const p = m.sel; g.strokeStyle = 'rgba(255,243,107,0.6)'; g.lineWidth = 3; g.setLineDash([8, 8]);
          g.beginPath(); g.moveTo(m.ball.x, m.ball.y); g.lineTo(m.ball.x + Math.cos(p.dir) * (60 + m.charge * 140), m.ball.y + Math.sin(p.dir) * (60 + m.charge * 140)); g.stroke(); g.setLineDash([]);
        }
        const order = m.players.slice().sort((a, b) => a.y - b.y);
        for (const p of order) drawPlayer(g, p, m);
        drawBall(g, m.ball);
        for (const q of m.particles) { g.globalAlpha = Math.max(0, Math.min(1, q.life / q.max * 1.6)); g.fillStyle = q.color; g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
        g.globalAlpha = 1;
        drawHud(g, m, ui);
        if (screen === 'play' || screen === 'paused') {
          banner(g, m);
          if (m.phase === 'kickoff') text(g, m.phaseT > 0.5 ? 'READY' : 'PLAY!', C.CX, 250, '54px ' + C.DISPLAY, 'rgba(255,255,255,0.92)');
        }
        if (screen === 'title') titleOverlay(g, m, ui);
        if (screen === 'full') fullOverlay(g, m, ui);
        if (screen === 'paused') {
          g.fillStyle = 'rgba(6,12,20,0.7)'; g.fillRect(0, 0, C.W, C.H);
          text(g, 'PAUSED', C.CX, 330, '96px ' + C.DISPLAY, '#ffffff');
          text(g, 'P or ENTER to resume   ·   ESC for the title screen', C.CX, 410, 'bold 20px ' + C.FONT, '#cfe3f5');
        }
        g.restore();
      },
    };
  };
})();
