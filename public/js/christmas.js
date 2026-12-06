(() => {
  const param = new URLSearchParams(location.search).get('christmas');
  if (param === 'on' || param === 'off') localStorage.setItem('christmas', param);
  const pref = localStorage.getItem('christmas');
  const today = new Date();
  const inSeason = today.getMonth() === 11 || (today.getMonth() === 0 && today.getDate() <= 6);
  if (pref === 'off' || (pref !== 'on' && !inSeason)) return;
  document.documentElement.classList.add('christmas');

  const STAGE_W = 1920, STAGE_H = 1080;
  const TAU = Math.PI * 2;
  const GRAVITY = 1700;
  const BALL_MAX = 150, BALL_GROW = 0.8, BALL_MIN_THROW = 10, BALL_OFFSET_X = 16, BALL_OFFSET_Y = 28;
  const THROW_SPEED = 4000, THROW_GAIN = 0.42, THROW_MAX = 2500, THROW_COOLDOWN = 450;
  const PULL_RADIUS = 190, PULL = 2600;
  const HAND_PUSH = 1500;
  const STORM_MS = 6500;
  const AVATARS = 'img[class*="avatar"]';
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function crystal(kind, bold) {
    const size = 72, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    g.strokeStyle = '#fff';
    g.fillStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.shadowColor = 'rgba(45, 110, 205, 0.95)';
    g.shadowBlur = 6;
    const R = size * 0.4;
    const twigs = [
      [[0.38, 0.3], [0.62, 0.24], [0.82, 0.13]],
      [[0.5, 0.36], [0.74, 0.2]],
      [[0.3, 0.16], [0.52, 0.3], [0.74, 0.16]],
      [[0.6, 0.4]],
      [[0.34, 0.22], [0.58, 0.22], [0.8, 0.22]]
    ][kind];
    for (let arm = 0; arm < 6; arm++) {
      g.save();
      g.rotate(arm * TAU / 6);
      g.lineWidth = bold ? 7 : 4.4;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -R);
      g.stroke();
      g.lineWidth = bold ? 5.5 : 3.4;
      for (const [at, len] of twigs) {
        for (const side of [-1, 1]) {
          g.beginPath();
          g.moveTo(0, -R * at);
          g.lineTo(side * R * len * 0.87, -R * at - R * len * 0.5);
          g.stroke();
        }
      }
      if (!bold && (kind === 1 || kind === 3)) {
        g.beginPath();
        g.moveTo(0, -R - 4);
        g.lineTo(3.4, -R);
        g.lineTo(0, -R + 4);
        g.lineTo(-3.4, -R);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
    g.beginPath();
    for (let k = 0; k < 6; k++) g.lineTo(Math.sin(k * TAU / 6) * R * 0.17, -Math.cos(k * TAU / 6) * R * 0.17);
    g.closePath();
    g.lineWidth = bold ? 4.5 : 3.2;
    g.stroke();
    return c;
  }

  function start() {
    const canvas = document.createElement('canvas');
    canvas.id = 'xmas-snow';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const sprites = [[], [crystal(1, true), crystal(3, true)], [0, 1, 2, 3, 4].map(kind => crystal(kind, false))];
    let W = 0, H = 0, dpr = 1;
    let view = { ox: 0, oy: 0, s: 1, game: false, off: false };
    let colliders = [];
    let socket = null;
    const pointer = { x: -9999, y: -9999, trail: [], seen: false };
    const flakes = [];
    const balls = [];
    const puffs = [];
    const splats = [];
    const remote = {};
    const held = { travel: 0, rot: 0, sent: 0, sentAt: 0, thrownAt: 0 };
    const storm = { until: 0, dir: 1 };

    const me = () => window.currentUsername || null;
    const heldRadius = travel => travel < 150 ? 0 : Math.min(BALL_MAX, 3 + Math.sqrt(travel) * BALL_GROW);
    const toWorld = (x, y) => ({ x: (x - view.ox) / view.s, y: (y - view.oy) / view.s });

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = innerWidth;
      H = innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      measure();
    }

    function measure() {
      const screen = document.querySelector('.screen-container.active');
      const off = !!screen && screen.id.startsWith('drawing-');
      const stage = screen && screen.id === 'game-screen' ? document.getElementById('vgm-stage') : null;
      if (stage) {
        const r = stage.getBoundingClientRect();
        view = { ox: r.left, oy: r.top, s: r.width / STAGE_W || 1, game: true, off };
      } else {
        view = { ox: 0, oy: 0, s: 1, game: false, off };
        for (const k of Object.keys(remote)) delete remote[k];
      }
      canvas.style.display = off ? 'none' : '';
      colliders = [];
      if (!screen || off) return;
      for (const el of screen.querySelectorAll(AVATARS)) {
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        const box = el.closest('.chat-box');
        if (box) {
          const b = box.getBoundingClientRect();
          if (r.bottom < b.top + 4 || r.top > b.bottom - 4) continue;
        }
        const a = toWorld(r.left, r.top);
        colliders.push({ el, x: a.x, y: a.y, w: r.width / view.s, h: r.height / view.s });
      }
    }

    function spawnFlake(depth, extra) {
      const z = depth === 0 ? rand(0, 0.33) : depth === 1 ? rand(0.4, 0.7) : rand(0.8, 1);
      return {
        depth, extra, z,
        x: rand(-40, W + 40), y: rand(-H, H),
        size: depth === 0 ? rand(1, 2.3) : depth === 1 ? rand(13, 20) : rand(27, 40),
        fall: depth === 0 ? rand(26, 50) : depth === 1 ? rand(48, 78) : rand(82, 118),
        sway: rand(8, 26), swayAt: rand(0, TAU), swaySpeed: rand(0.5, 1.3),
        rot: rand(0, TAU), spin: rand(-0.7, 0.7), flip: rand(0, TAU), flipSpeed: rand(0.5, 1.5),
        kind: Math.floor(rand(0, sprites[depth].length)), alpha: depth === 0 ? rand(0.45, 0.85) : depth === 1 ? rand(0.6, 0.8) : rand(0.75, 0.92),
        dvx: 0, dvy: 0
      };
    }

    function populate(strength) {
      const area = W * H;
      const want = [Math.round(area / 19000), Math.round(area / 50000), Math.round(area / 170000)];
      const have = [0, 0, 0];
      for (const f of flakes) if (!f.extra) have[f.depth]++;
      for (let d = 0; d < 3; d++) for (let k = have[d]; k < want[d]; k++) flakes.push(spawnFlake(d, false));
      const extras = flakes.reduce((n, f) => n + (f.extra ? 1 : 0), 0);
      const wantExtras = Math.round((want[0] + want[1] + want[2]) * 2.2 * strength);
      for (let k = extras; k < wantExtras; k++) {
        const f = spawnFlake(Math.random() < 0.55 ? 0 : Math.random() < 0.8 ? 1 : 2, true);
        f.y = rand(-H * 0.6, -20);
        flakes.push(f);
      }
    }

    function puff(x, y, count, speed) {
      for (let k = 0; k < count; k++) {
        const a = rand(0, TAU), v = rand(speed * 0.25, speed);
        puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, r: rand(1.5, 4.5), life: rand(0.35, 0.7), age: 0 });
      }
    }

    function burst(ball) {
      ball.dead = true;
      puff(ball.x, ball.y, 10 + Math.round(ball.r * 0.6), 260 + ball.r * 6);
    }

    let audio = null, lastSound = 0;
    const wake = () => {
      if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (err) { audio = null; } }
    };
    function sound(thrown, size) {
      const now = performance.now();
      if (!audio || audio.state !== 'running' || now - lastSound < 50) return;
      lastSound = now;
      const t = audio.currentTime, len = thrown ? 0.17 : 0.22;
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** (thrown ? 1.3 : 2.6);
      const noise = audio.createBufferSource();
      noise.buffer = buffer;
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      if (thrown) {
        filter.type = 'bandpass';
        filter.Q.value = 0.8;
        filter.frequency.setValueAtTime(420, t);
        filter.frequency.exponentialRampToValueAtTime(1800, t + len);
        gain.gain.value = 0.1;
      } else {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.max(420, 1700 - size * 24), t);
        filter.frequency.exponentialRampToValueAtTime(240, t + len);
        gain.gain.value = 0.2;
        const thump = audio.createOscillator();
        const body = audio.createGain();
        thump.frequency.setValueAtTime(Math.max(70, 165 - size * 1.5), t);
        thump.frequency.exponentialRampToValueAtTime(52, t + 0.13);
        body.gain.setValueAtTime(0.16, t);
        body.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        thump.connect(body);
        body.connect(audio.destination);
        thump.start(t);
        thump.stop(t + 0.16);
      }
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);
      noise.start(t);
    }

    function launch(owner, id, x, y, vx, vy, r) {
      const ball = { owner, id, x, y, vx, vy, r, rot: rand(0, TAU), spin: rand(-9, 9), hits: 0, age: 0, dead: false };
      balls.push(ball);
      if (balls.length > 40) balls.shift();
      return ball;
    }

    const own = ball => !view.game || ball.owner === (me() || '');
    function report(ball, tx, ty) {
      if (socket && view.game) socket.emit('vgmSnowHit', { id: ball.id, x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, r: ball.r, hits: ball.hits, dead: ball.dead, tx, ty });
    }

    function throwMine(vx, vy) {
      const r = heldRadius(held.travel);
      const p = toWorld(pointer.x, pointer.y);
      const speed = Math.hypot(vx, vy);
      const out = Math.min(THROW_MAX, speed * THROW_GAIN) / speed;
      const shot = { id: Math.floor(Math.random() * 1e9), x: p.x + BALL_OFFSET_X, y: p.y + BALL_OFFSET_Y, vx: vx * out, vy: vy * out, r };
      launch(me() || '', shot.id, shot.x, shot.y, shot.vx, shot.vy, shot.r);
      sound(true, r);
      held.travel = 0;
      held.thrownAt = performance.now();
      if (socket && view.game) {
        socket.emit('vgmSnowThrow', shot);
        held.sent = 0;
      }
    }

    function onMove(e) {
      if (view.off) return;
      const now = performance.now();
      const p = toWorld(e.clientX, e.clientY);
      const busy = !!document.querySelector('.vgm-speaker, .vgm-deck.mine, .vgm-puzzle');
      if (busy) held.travel = 0;
      else if (pointer.seen) {
        const last = toWorld(pointer.x, pointer.y);
        const step = Math.hypot(p.x - last.x, p.y - last.y);
        if (step < 400) {
          held.travel += step;
          held.rot += step / 26;
        }
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.seen = true;
      const trail = pointer.trail;
      trail.push({ x: p.x, y: p.y, t: now });
      while (trail.length > 2 && now - trail[0].t > 70) trail.shift();
      const first = trail[0];
      const dt = (now - first.t) / 1000;
      if (busy || dt < 0.025 || now - held.thrownAt < THROW_COOLDOWN || heldRadius(held.travel) < BALL_MIN_THROW) return;
      const vx = (p.x - first.x) / dt, vy = (p.y - first.y) / dt;
      if (Math.hypot(vx, vy) >= THROW_SPEED) throwMine(vx, vy);
    }

    function stepFlakes(dt, t, now) {
      const left = storm.until - now;
      const strength = left > 0 ? Math.min(1, left / 1500) * Math.min(1, (STORM_MS - left) / 350 + 0.35) : 0;
      populate(strength);
      const wind = 22 * Math.sin(t * 0.13) + 14 * Math.sin(t * 0.037 + 1.7) + storm.dir * strength * (520 + 260 * Math.sin(t * 2.3));
      const speed = 1 + strength * 1.9;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.swayAt += f.swaySpeed * dt;
        f.rot += f.spin * dt * speed;
        f.flip += f.flipSpeed * dt * speed;
        const dx = pointer.x - f.x, dy = pointer.y - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist < PULL_RADIUS && dist > 1) {
          const k = (1 - dist / PULL_RADIUS) ** 2 * PULL * (0.4 + f.z * 0.6) / Math.max(dist, 30);
          f.dvx += dx * k * dt;
          f.dvy += dy * k * dt;
        }
        const damp = Math.exp(-dt * 2.4);
        f.dvx *= damp;
        f.dvy *= damp;
        f.x += (wind * (0.35 + f.z) + Math.cos(f.swayAt) * f.sway + f.dvx) * dt;
        f.y += (f.fall * speed + f.dvy) * dt;
        if (f.y > H + 30 || f.x < -80 || f.x > W + 80) {
          if (f.extra && strength === 0) { flakes.splice(i, 1); continue; }
          if (f.y > H + 30) { f.y = rand(-60, -20); f.x = rand(-40, W + 40); }
          else f.x = f.x < 0 ? W + 60 : -60;
          f.dvx = f.dvy = 0;
        }
      }
    }

    function hitBox(ball, box) {
      const cx = clamp(ball.x, box.x, box.x + box.w), cy = clamp(ball.y, box.y, box.y + box.h);
      let nx = ball.x - cx, ny = ball.y - cy;
      let dist = Math.hypot(nx, ny);
      if (dist >= ball.r) return false;
      if (dist < 0.001) {
        const mx = ball.x - (box.x + box.w / 2), my = ball.y - (box.y + box.h / 2);
        if (Math.abs(mx) / box.w > Math.abs(my) / box.h) { nx = Math.sign(mx) || 1; ny = 0; }
        else { nx = 0; ny = Math.sign(my) || -1; }
        if (nx) ball.x = box.x + box.w / 2 + nx * (box.w / 2 + ball.r);
        else ball.y = box.y + box.h / 2 + ny * (box.h / 2 + ball.r);
      } else {
        nx /= dist;
        ny /= dist;
        ball.x += nx * (ball.r - dist);
        ball.y += ny * (ball.r - dist);
      }
      const along = ball.vx * nx + ball.vy * ny;
      if (along < 0) {
        ball.vx -= 1.55 * along * nx;
        ball.vy -= 1.55 * along * ny;
      }
      ball.spin = -ball.spin * 0.6 + rand(-4, 4);
      return true;
    }

    function mark(box, x, y, r) {
      splats.push({ el: box.el, fx: clamp((x - box.x) / box.w, 0.15, 0.85), fy: clamp((y - box.y) / box.h, 0.15, 0.85), size: clamp(r / 30, 0.45, 1), age: 0, seed: Math.random() * 1000 });
      if (splats.length > 30) splats.shift();
      box.el.classList.remove('xmas-hit');
      void box.el.offsetWidth;
      box.el.classList.add('xmas-hit');
    }

    function hitAvatar(ball, box) {
      const tx = ball.x, ty = ball.y;
      ball.hits++;
      puff(tx, ty, 7, 190);
      sound(false, ball.r);
      mark(box, tx, ty, ball.r);
      if (ball.hits >= 3 || Math.hypot(ball.vx, ball.vy) < 170) burst(ball);
      report(ball, tx, ty);
    }

    function nearest(x, y, reach) {
      let best = null, bestDist = reach;
      for (const box of colliders) {
        const dist = Math.hypot(x - clamp(x, box.x, box.x + box.w), y - clamp(y, box.y, box.y + box.h));
        if (dist < bestDist) { best = box; bestDist = dist; }
      }
      return best;
    }

    function heldBalls() {
      const list = [];
      const mine = heldRadius(held.travel);
      if (mine > 0 && pointer.seen) {
        const p = toWorld(pointer.x, pointer.y);
        const trail = pointer.trail, a = trail[0], b = trail[trail.length - 1];
        const fresh = b && performance.now() - b.t < 90 && b.t > a.t;
        const span = fresh ? (b.t - a.t) / 1000 : 1;
        list.push({ owner: me() || '', x: p.x + BALL_OFFSET_X, y: p.y + BALL_OFFSET_Y, vx: fresh ? (b.x - a.x) / span : 0, vy: fresh ? (b.y - a.y) / span : 0, r: mine, rot: held.rot });
      }
      for (const [name, o] of Object.entries(remote)) {
        if (o.r > 0 && o.seen) list.push({ owner: name, x: o.x + BALL_OFFSET_X, y: o.y + BALL_OFFSET_Y, vx: o.vx, vy: o.vy, r: o.r, rot: o.rot });
      }
      return list;
    }

    function stepBalls(dt, inHand) {
      const steps = 4, h = dt / steps;
      for (let n = 0; n < steps; n++) {
        for (const b of balls) {
          if (b.dead) continue;
          b.vy += GRAVITY * h;
          b.x += b.vx * h;
          b.y += b.vy * h;
          if (!own(b)) continue;
          for (const box of colliders) if (hitBox(b, box)) { hitAvatar(b, box); if (b.dead) break; }
          if (b.dead) continue;
          for (const other of inHand) {
            if (other.owner === b.owner && b.age < 0.35) continue;
            const dx = b.x - other.x, dy = b.y - other.y, dist = Math.hypot(dx, dy), gap = other.r + b.r - dist;
            if (gap <= 0 || dist < 0.001) continue;
            const nx = dx / dist, ny = dy / dist;
            b.x += nx * gap;
            b.y += ny * gap;
            const closing = (b.vx - clamp(other.vx, -HAND_PUSH, HAND_PUSH)) * nx + (b.vy - clamp(other.vy, -HAND_PUSH, HAND_PUSH)) * ny;
            if (closing < 0) {
              b.vx -= 1.7 * closing * nx;
              b.vy -= 1.7 * closing * ny;
            }
            b.spin = rand(-9, 9);
            b.hits++;
            sound(false, b.r);
            puff(b.x - nx * b.r, b.y - ny * b.r, 8, 220);
            if (b.hits >= 3) burst(b);
            report(b, b.x, b.y);
            break;
          }
        }
        for (let i = 0; i < balls.length; i++) {
          const a = balls[i];
          if (a.dead) continue;
          for (let j = i + 1; j < balls.length; j++) {
            const b = balls[j];
            if (b.dead) continue;
            const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), gap = a.r + b.r - dist;
            if (gap <= 0 || dist < 0.001) continue;
            const ownA = own(a), ownB = own(b);
            if (!ownA && !ownB) continue;
            const nx = dx / dist, ny = dy / dist, ma = a.r * a.r, mb = b.r * b.r;
            const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
            const j1 = closing > 0 ? 1.7 * closing / (1 / ma + 1 / mb) : 0;
            if (ownA) {
              a.x -= nx * gap * mb / (ma + mb);
              a.y -= ny * gap * mb / (ma + mb);
            }
            if (ownB) {
              b.x += nx * gap * ma / (ma + mb);
              b.y += ny * gap * ma / (ma + mb);
            }
            if (!j1) continue;
            puff((a.x + b.x) / 2, (a.y + b.y) / 2, 9, 230);
            sound(false, (a.r + b.r) / 2);
            if (ownA) {
              a.vx -= j1 / ma * nx;
              a.vy -= j1 / ma * ny;
              if (++a.hits >= 3) burst(a);
              report(a, a.x, a.y);
            }
            if (ownB) {
              b.vx += j1 / mb * nx;
              b.vy += j1 / mb * ny;
              if (++b.hits >= 3) burst(b);
              report(b, b.x, b.y);
            }
          }
        }
      }
      const bottom = (H - view.oy) / view.s, right = (W - view.ox) / view.s, leftEdge = -view.ox / view.s;
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.age += dt;
        b.rot += b.spin * dt;
        if (b.dead || b.age > 8 || b.y - b.r > bottom + 60 || b.x < leftEdge - 200 || b.x > right + 200) balls.splice(i, 1);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        p.vy += GRAVITY * 0.35 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.age >= p.life) puffs.splice(i, 1);
      }
      for (let i = splats.length - 1; i >= 0; i--) {
        splats[i].age += dt;
        if (splats[i].age > 2.6 || !splats[i].el.isConnected) splats.splice(i, 1);
      }
    }

    function drawBall(x, y, r, rot) {
      const sx = view.ox + x * view.s, sy = view.oy + y * view.s, sr = r * view.s;
      if (sr < 1.5) return;
      const shade = ctx.createRadialGradient(sx - sr * 0.35, sy - sr * 0.4, sr * 0.1, sx, sy, sr);
      shade.addColorStop(0, '#fff');
      shade.addColorStop(0.7, '#f4f9ff');
      shade.addColorStop(1, '#c4daf4');
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(140, 180, 230, 0.4)';
      ctx.beginPath();
      ctx.arc(sx - sr * 0.28, sy - sr * 0.32, sr * 1.12, 0, TAU);
      ctx.rect(sx + sr * 2, sy - sr * 2, -sr * 4, sr * 4);
      ctx.fill('evenodd');
      ctx.fillStyle = '#d3e4f7';
      for (let k = 0; k < 5; k++) {
        const a = rot + k * 1.31, d = sr * (0.25 + (k % 3) * 0.24);
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, sr * (0.07 + (k % 2) * 0.05), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = '#6f9fd8';
      ctx.lineWidth = Math.max(1.4, sr * 0.09);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.stroke();
    }

    function draw(inHand) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      for (const f of flakes) {
        if (f.depth !== 0) continue;
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size, 0, TAU);
        ctx.fill();
      }
      const crystals = (depth) => {
        for (const f of flakes) {
          if (f.depth !== depth) continue;
          const k = f.size / 72 * dpr;
          let squash = Math.cos(f.flip);
          if (Math.abs(squash) < 0.28) squash = squash < 0 ? -0.28 : 0.28;
          const cos = Math.cos(f.rot) * k, sin = Math.sin(f.rot) * k;
          ctx.setTransform(cos * squash, sin * squash, -sin, cos, f.x * dpr, f.y * dpr);
          ctx.globalAlpha = f.alpha;
          ctx.drawImage(sprites[depth][f.kind], -36, -36);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
      };
      crystals(1);
      for (const s of splats) {
        const r = s.el.getBoundingClientRect();
        if (!r.width) continue;
        const fade = s.age < 1.6 ? 1 : 1 - (s.age - 1.6);
        const x = r.left + r.width * s.fx, y = r.top + r.height * s.fy + s.age * 3, unit = Math.min(9, r.width * 0.2) * s.size;
        ctx.globalAlpha = Math.max(0, fade) * 0.95;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#a9c8ec';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = s.seed + k * 1.05, d = k ? unit * 1.15 : 0, rr = k ? unit * (0.55 + ((s.seed * (k + 3)) % 1) * 0.45) : unit * 1.25;
          ctx.moveTo(x + Math.cos(a) * d + rr, y + Math.sin(a) * d);
          ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, 0, TAU);
        }
        ctx.stroke();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const b of balls) drawBall(b.x, b.y, b.r, b.rot);
      for (const b of inHand) if (b.r > 0) drawBall(b.x, b.y, b.r, b.rot);
      ctx.fillStyle = '#fff';
      for (const p of puffs) {
        ctx.globalAlpha = 1 - p.age / p.life;
        ctx.beginPath();
        ctx.arc(view.ox + p.x * view.s, view.oy + p.y * view.s, p.r * view.s, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      crystals(2);
    }

    function share(now) {
      if (!socket || !view.game) return;
      const r = Math.round(heldRadius(held.travel));
      if (r === held.sent || (now - held.sentAt < 160 && r !== 0)) return;
      held.sent = r;
      held.sentAt = now;
      socket.emit('vgmSnow', { r });
    }

    let last = performance.now(), measured = 0;
    function frame(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (now - measured > 200) { measured = now; measure(); }
      if (!view.off) {
        for (const o of Object.values(remote)) {
          if (!o.seen) continue;
          const ease = 1 - Math.exp(-dt * 30);
          const step = Math.hypot(o.tx - o.x, o.ty - o.y) * ease;
          o.vx = (o.tx - o.x) * ease / dt;
          o.vy = (o.ty - o.y) * ease / dt;
          o.x += (o.tx - o.x) * ease;
          o.y += (o.ty - o.y) * ease;
          o.rot += step / 26;
        }
        const inHand = heldBalls();
        stepFlakes(dt, now / 1000, now);
        stepBalls(dt, inHand);
        draw(inHand);
        share(now);
      }
      requestAnimationFrame(frame);
    }

    function blizzard() {
      storm.until = performance.now() + STORM_MS;
      storm.dir = Math.random() < 0.5 ? -1 : 1;
      for (const f of flakes) {
        f.dvx += rand(240, 720) * (Math.random() < 0.5 ? -1 : 1);
        f.dvy += rand(-420, 160);
      }
    }

    const seat = name => remote[name] || (remote[name] = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, r: 0, rot: 0, seen: false });
    function listen() {
      socket.on('nudgeReceived', blizzard);
      socket.on('vgmCursor', ({ username, x, y, gone }) => {
        if (!view.game || !username || username === me()) return;
        if (gone) { delete remote[username]; return; }
        const o = seat(username);
        o.tx = x * STAGE_W;
        o.ty = y * STAGE_H;
        if (!o.seen) { o.x = o.tx; o.y = o.ty; o.seen = true; }
      });
      socket.on('vgmSnow', ({ username, r }) => {
        if (view.game && username && username !== me()) seat(username).r = r;
      });
      socket.on('vgmSnowThrow', ({ username, id, x, y, vx, vy, r }) => {
        if (!view.game || !username || username === me()) return;
        seat(username).r = 0;
        launch(username, id, x, y, vx, vy, r);
        sound(true, r);
      });
      socket.on('vgmSnowHit', ({ username, id, x, y, vx, vy, r, hits, dead, tx, ty }) => {
        if (!view.game || !username || username === me()) return;
        const ball = balls.find(b => b.owner === username && b.id === id && !b.dead) || launch(username, id, x, y, vx, vy, r);
        Object.assign(ball, { x, y, vx, vy, hits });
        ball.spin = rand(-9, 9);
        sound(false, r);
        puff(tx, ty, 7, 190);
        const box = nearest(tx, ty, r + 45);
        if (box) mark(box, tx, ty, r);
        if (dead) burst(ball);
      });
    }

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    import(new URL('js/core/index.js', document.baseURI).href).then(m => {
      socket = m.socketManager.connect();
      if (socket) listen();
    }).catch(() => {});
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
