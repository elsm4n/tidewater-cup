// Boot, input and the one loop. Input is read every frame, the match advances in fixed 1/60 s
// steps, and the renderer paints what is there. Screens: title (over a live exhibition match),
// play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene from a
// real AI-v-AI match, paints it and sets window.__shotReady, for the screenshots.
(function () {
  const C = TC.cfg;
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedParam = Number.parseInt(params.get('seed') || '', 10);
  const baseSeed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
  const canvas = document.getElementById('game');
  const status = document.getElementById('status');
  const renderer = TC.createRenderer(canvas);
  const NO_INPUT = { mx: 0, my: 0, sprint: false, shootHeld: false, shootRel: false, pass: false, sw: false, aim: null };

  function readBest() { try { return window.localStorage.getItem(C.BEST_KEY) || ''; } catch (e) { return ''; } }
  function saveBest(v) { try { window.localStorage.setItem(C.BEST_KEY, v); } catch (e) { /* storage off: the record lasts this visit */ } }

  function runShot(name) {
    const m = TC.createMatch(baseSeed, { human: false });
    let screen = 'play';
    const run = (until, limit) => { for (let i = 0; i < limit && !until(); i += 1) TC.step(m, C.STEP, NO_INPUT); };
    if (name === 'play') run(() => m.clock > 14 && m.phase === 'play' && m.ball.owner && m.ball.owner.team === 0 && !m.ball.owner.gk && m.ball.x > C.CX, 20000);
    else if (name === 'goal') run(() => m.phase === 'goal' && m.phaseT < 2.2, 40000);
    else if (name === 'end') { run(() => m.phase === 'full', 60000); screen = 'full'; } else { run(() => m.clock > 6, 2000); screen = 'title'; }
    if (name === 'play') { m.human = true; m.sel = m.ball.owner; m.charge = 0.6; m.stamina = 0.7; }
    const ui = { difficulty: 1, difficultyName: 'PRO', best: '', muted: false };
    let painted = 0;
    (function paint() {
      renderer.draw(m, screen, ui);
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint); else window.__shotReady = true;
    })();
  }

  function runGame() {
    const keys = new Set();
    let screen = 'title', difficulty = 1, best = readBest();
    let match = TC.createMatch(baseSeed, { human: false });
    let games = 0, acc = 0, last = performance.now();
    let mouseDown = false, mouseAim = null, mouse = { x: C.CX, y: C.CY };
    const pressed = { shootRel: false, pass: false, sw: false, aim: null };
    const announce = (s) => { status.textContent = s; };

    function start() {
      games += 1;
      match = TC.createMatch((baseSeed + games * 7919) >>> 0, { human: true, difficulty });
      screen = 'play'; acc = 0;
      TC.audio.unlock(); TC.audio.crowdLevel(0.06);
      announce('Kick off. You are the Harbor Kites, attacking right.');
    }
    function toTitle() { screen = 'title'; match = TC.createMatch((baseSeed + games * 31 + 5) >>> 0, { human: false }); announce('Tidewater Cup. Press Enter to kick off.'); }
    function confirm() {
      if (screen === 'title' || screen === 'full') start();
      else if (screen === 'paused') screen = 'play';
    }

    window.addEventListener('keydown', (e) => {
      const k = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      keys.add(k); TC.audio.unlock();
      if (k === 'Enter') confirm();
      else if (k === 'Space' && screen !== 'play' && screen !== 'paused') confirm();
      else if (k === 'KeyP' && (screen === 'play' || screen === 'paused')) { screen = screen === 'play' ? 'paused' : 'play'; announce(screen === 'paused' ? 'Paused.' : 'Playing.'); }
      else if (k === 'Escape' && screen !== 'title') toTitle();
      else if (k === 'KeyM') TC.audio.toggleMute();
      else if (k === 'KeyE') pressed.pass = true;
      else if (k === 'KeyQ' || k === 'Tab') pressed.sw = true;
      else if (screen === 'title' && /^Digit[123]$/.test(k)) difficulty = Number(k.slice(5)) - 1;
      else if (screen === 'title' && (k === 'ArrowDown' || k === 'KeyS')) difficulty = (difficulty + 1) % 3;
      else if (screen === 'title' && (k === 'ArrowUp' || k === 'KeyW')) difficulty = (difficulty + 2) % 3;
    });
    window.addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space' && screen === 'play') { pressed.shootRel = true; pressed.aim = null; } });
    window.addEventListener('blur', () => { keys.clear(); mouseDown = false; });
    canvas.addEventListener('mousemove', (e) => { mouse = renderer.toGame(e.clientX, e.clientY); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      TC.audio.unlock(); mouse = renderer.toGame(e.clientX, e.clientY);
      if (screen === 'title') {
        // Clicking a difficulty row selects it; clicking anywhere else kicks off.
        const row = Math.floor((mouse.y - 378) / 48);
        if (mouse.x > 674 && mouse.x < 1006 && row >= 0 && row < 3 && (mouse.y - 378) % 48 < 38) { difficulty = row; return; }
        start(); return;
      }
      if (screen !== 'play') { confirm(); return; }
      if (e.button === 0) mouseDown = true; else if (e.button === 2) pressed.pass = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0 && mouseDown) { mouseDown = false; if (screen === 'play') { pressed.shootRel = true; pressed.aim = { x: mouse.x, y: mouse.y }; } } });
    document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play') screen = 'paused'; });

    const down = (...codes) => codes.some((c) => keys.has(c));
    function readInput() {
      const inp = {
        mx: (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0),
        my: (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0),
        sprint: down('ShiftLeft', 'ShiftRight'), shootHeld: keys.has('Space') || mouseDown,
        shootRel: pressed.shootRel, pass: pressed.pass, sw: pressed.sw, aim: pressed.aim,
      };
      pressed.shootRel = false; pressed.pass = false; pressed.sw = false; pressed.aim = null;
      return inp;
    }

    function sounds(m, loud) {
      for (const ev of m.events) {
        if (ev.type === 'goal') { TC.audio.goal(); if (loud) announce('Goal for ' + C.TEAMS[ev.team].name + '. ' + m.score[0] + ' to ' + m.score[1] + '.'); }
        if (!loud) continue;
        if (ev.type === 'kick') TC.audio.kick(ev.power);
        else if (ev.type === 'bounce') TC.audio.bounce();
        else if (ev.type === 'tackle') TC.audio.tackle();
        else if (ev.type === 'whistle') TC.audio.whistle(ev.long);
        else if (ev.type === 'save' || ev.type === 'post') TC.audio.save();
      }
    }

    function frame(now) {
      requestAnimationFrame(frame);
      acc += Math.min((now - last) / 1000, 0.25); last = now;
      if (screen === 'paused' || screen === 'full') { acc = 0; if (screen === 'full') { match.t += 1 / 60; TC.step(match, C.STEP, NO_INPUT); } } else {
        let inp = screen === 'play' ? readInput() : NO_INPUT;
        while (acc >= C.STEP) {
          TC.step(match, C.STEP, inp);
          sounds(match, screen === 'play');
          acc -= C.STEP;
          // One-shot presses belong to the first step of the frame only.
          if (inp !== NO_INPUT) inp = Object.assign({}, inp, { shootRel: false, pass: false, sw: false });
          if (match.phase === 'full') {
            if (screen === 'play') {
              screen = 'full'; TC.audio.crowdLevel(0.03);
              const line = match.score[0] + ' - ' + match.score[1] + ' v ' + C.DIFFICULTY[difficulty].name;
              if (match.score[0] > match.score[1]) { best = line; saveBest(line); }
              announce('Full time. ' + match.score[0] + ' to ' + match.score[1] + '.');
            } else match = TC.createMatch((baseSeed + Math.floor(now)) >>> 0, { human: false });
            break;
          }
        }
      }
      renderer.draw(match, screen, { difficulty, difficultyName: C.DIFFICULTY[difficulty].name, best, muted: TC.audio.muted });
    }
    announce('Tidewater Cup. Press Enter or click to kick off.');
    requestAnimationFrame(frame);
  }

  if (shot) runShot(shot); else runGame();
})();
