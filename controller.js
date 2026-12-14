// battle.training Armor controller — "Ironclaw" v1 (Season 3, rules s3.0.1)
// Built with AI assistance (Muse). Strategy: A* terrain-aware movement (never drives
// into buildings/ruins/water), squad focus-fire on the weakest valuable contact with
// shell-travel lead, front-armor facing, range keeping, objective timing
// (flanks early, centre after it opens), ammo discipline (fire only with clear LOS).
const FP = 65536, FULL = 4096;
const DRAFT = ["mbt", "mbt", "mbt"];

let R, M, SIDE, W, H, pass, cost, spawn;
let paths = {};      // unitId -> {pts:[[x,y]...], i, goalKey, tick}
let lastSeen = {};   // contactId -> {x,y,tick,kind,hpFrac}
let blockedUntil = {};

function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function angleTo(ax, ay, bx, by) { return Math.round(Math.atan2(by - ay, bx - ax) / (2 * Math.PI) * FULL) & (FULL - 1); }
function angDiff(a, b) { let d = (b - a) & (FULL - 1); return d > FULL / 2 ? d - FULL : d; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function tilePass(tx, ty) { return tx >= 0 && ty >= 0 && tx < W && ty < H && pass[ty * W + tx]; }

// --- A* over the tile grid, cost = 1/terrainSpeed, 8-connected, no corner cutting ---
function astar(sx, sy, gx, gy) {
  if (!tilePass(gx, gy)) { // nudge goal to nearest passable ring
    let found = false;
    for (let r = 1; r <= 6 && !found; r++)
      for (let dy = -r; dy <= r && !found; dy++)
        for (let dx = -r; dx <= r; dx++)
          if (tilePass(gx + dx, gy + dy)) { gx += dx; gy += dy; found = true; break; }
    if (!found) return null;
  }
  const N = W * H, gS = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = []; // [f, idx]
  const push = (f, i) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { let l = 2 * c + 1, r = l + 1, m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const h = (x, y) => Math.hypot(gx - x, gy - y);
  const s = sy * W + sx, goal = gy * W + gx;
  gS[s] = 0; push(h(sx, sy), s);
  const DIRS = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[-1,1,1.414],[1,-1,1.414],[-1,-1,1.414]];
  let iter = 0;
  while (heap.length && iter++ < 20000) {
    const [, cur] = pop();
    if (cur === goal) {
      const pts = []; let c = cur;
      while (c !== -1) { pts.push([c % W, (c / W) | 0]); c = from[c]; }
      return pts.reverse();
    }
    if (closed[cur]) continue; closed[cur] = 1;
    const cx = cur % W, cy = (cur / W) | 0;
    for (const [dx, dy, dc] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!tilePass(nx, ny)) continue;
      if (dx && dy && (!tilePass(cx + dx, cy) || !tilePass(cx, cy + dy))) continue;
      const ni = ny * W + nx, ng = gS[cur] + dc * cost[ni];
      if (ng < gS[ni]) { gS[ni] = ng; from[ni] = cur; push(ng + h(nx, ny), ni); }
    }
  }
  return null;
}
// straight-line ground clearance for path smoothing / LOS shells (ruin 6 + building 8 block)
function lineClear(ax, ay, bx, by, shell) {
  const d = dist(ax, ay, bx, by), steps = Math.max(1, Math.ceil(d / (FP * 0.5)));
  let forest = 0;
  for (let i = 1; i < steps; i++) {
    const t = i / steps, tx = Math.floor((ax + (bx - ax) * t) / FP), ty = Math.floor((ay + (by - ay) * t) / FP);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
    const c = M.terrain[ty * W + tx];
    if (shell) { if (c === 6 || c === 8) return false; if (c === 1 && ++forest > 8) return false; }
    else if (!pass[ty * W + tx]) return false;
  }
  return true;
}
function moveOrder(u, gx, gy, tick, speedFrac) {
  const key = Math.round(gx / FP) + "," + Math.round(gy / FP);
  let p = paths[u.id];
  if (!p || p.key !== key || tick - p.tick > 240) {
    const pts = astar(Math.floor(u.x / FP), Math.floor(u.y / FP), Math.floor(gx / FP), Math.floor(gy / FP));
    p = paths[u.id] = { pts: pts ? pts.map(([x, y]) => [x * FP + FP / 2, y * FP + FP / 2]) : [[gx, gy]], i: 0, key, tick };
  }
  // advance waypoints; skip ahead while straight line is clear
  while (p.i < p.pts.length - 1 && dist(u.x, u.y, p.pts[p.i][0], p.pts[p.i][1]) < FP * 1.6) p.i++;
  while (p.i < p.pts.length - 1 && lineClear(u.x, u.y, p.pts[p.i + 1][0], p.pts[p.i + 1][1], false)) p.i++;
  const wp = p.i < p.pts.length ? p.pts[p.i] : [gx, gy];
  const want = angleTo(u.x, u.y, wp[0], wp[1]);
  const spec = R.units[u.kind], d = angDiff(u.heading, want);
  const steer = clamp(Math.round(d / spec.turnRate * FP), -FP, FP);
  let throttle = Math.abs(d) > 700 ? Math.round(FP * 0.15) : Math.round(FP * (speedFrac ?? 1));
  if (dist(u.x, u.y, gx, gy) < FP * 1.2) throttle = 0;
  return { steer, throttle };
}

globalThis.controller = {
  draft(h) {
    const d = h.draft; if (!d) return undefined;
    const c = DRAFT.reduce((s, k) => s + (d.costs[k] ?? 99), 0);
    return c <= d.budget && DRAFT.every(k => d.roster.includes(k)) ? DRAFT.slice() : undefined;
  },
  hello(h) {
    R = h.rules; M = h.map; SIDE = h.side; W = M.width; H = M.height;
    pass = new Uint8Array(W * H); cost = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const sp = R.terrainSpeed[M.terrain[i]] ?? 0;
      pass[i] = sp > 0 ? 1 : 0;
      cost[i] = sp > 0 ? FP / sp : 999;
      if (M.terrain[i] === 1) cost[i] *= 1.3; // prefer not to fight from forest (sensor/shell penalty)
    }
    spawn = M.spawns[SIDE];
    paths = {}; lastSeen = {}; blockedUntil = {};
  },
  tick(o) {
    const units = o.units.filter(u => u.alive);
    for (const c of o.contacts) lastSeen[c.id] = { x: c.x, y: c.y, tick: o.tick, kind: c.kind, hpFrac: c.hpFrac };
    // squad centroid
    let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; }
    if (units.length) { cx /= units.length; cy /= units.length; }
    // focus target: weakest valuable contact near the squad (drones last for MBT guns)
    const kindVal = { mbt: 1.0, missile: 1.1, artillery: 1.1, apc: 0.9, engineer: 0.8, scout: 0.7, drone: 0.25 };
    let focus = null, focusScore = -1;
    for (const c of o.contacts) {
      const dTiles = dist(cx, cy, c.x, c.y) / FP;
      const s = (kindVal[c.kind] ?? 0.8) * (1.6 - c.hpFrac / FP) / (1 + dTiles / 18);
      if (s > focusScore) { focusScore = s; focus = c; }
    }
    // objective choice: centre (weight>=3) once open, else best flank we don't hold
    const centreOpen = o.tick >= (R.objectives?.centreOpensAt ?? 500);
    let obj = null, objScore = -1;
    for (const ob of o.objectives || []) {
      if (ob.owner === SIDE && ob.state === "held") continue;
      const isCentre = ob.weight >= 3;
      if (isCentre && !centreOpen) continue;
      const s = ob.weight / (1 + dist(cx, cy, ob.x, ob.y) / FP / 22) * (isCentre ? 1.6 : 1);
      if (s > objScore) { objScore = s; obj = ob; }
    }
    const myScore = o.score[SIDE], foeScore = o.score[1 - SIDE];
    const orders = [];
    units.forEach((u, idx) => {
      const spec = R.units[u.kind], order = { id: u.id };
      const gun = spec.gun;
      // nearest contact this unit can engage
      let tgt = focus, tgtD = tgt ? dist(u.x, u.y, tgt.x, tgt.y) : Infinity;
      if (tgt && (tgtD > gun.maxRange * 1.25 || !lineClear(u.x, u.y, tgt.x, tgt.y, true))) {
        let alt = null, altD = Infinity;
        for (const c of o.contacts) {
          if (c.kind === "drone" && !gun.antiAir) continue;
          const d = dist(u.x, u.y, c.x, c.y);
          if (d < altD && d <= gun.maxRange) { alt = c; altD = d; }
        }
        if (alt) { tgt = alt; tgtD = altD; }
      }
      const canShoot = tgt && gun.mode === "direct" && !(tgt.kind === "drone" && !gun.antiAir);
      // --- movement ---
      if (o.canMove) {
        if (u.blocked && o.tick >= (blockedUntil[u.id] || 0)) blockedUntil[u.id] = o.tick + 14;
        if (o.tick < (blockedUntil[u.id] || 0)) {
          order.throttle = -FP; order.steer = FP;
        } else if (canShoot && tgtD <= gun.maxRange) {
          // range-keep + front armor to threat; stop to shoot (move dispersion)
          const want = angleTo(u.x, u.y, tgt.x, tgt.y);
          const dAng = angDiff(u.heading, want);
          order.steer = clamp(Math.round(dAng / spec.turnRate * FP), -FP, FP);
          const ideal = gun.maxRange * 0.78;
          if (u.reload <= 12 && Math.abs(dAng) < 500) order.throttle = 0;
          else if (tgtD < ideal * 0.55) order.throttle = -Math.round(FP * 0.7);
          else if (tgtD > ideal && Math.abs(dAng) < 500) order.throttle = Math.round(FP * 0.8);
          else order.throttle = 0;
        } else {
          // go to objective with slight per-unit offset so we don't stack; late lead = hold
          let gx, gy;
          if (obj) {
            const off = (idx - (units.length - 1) / 2) * FP * 3.2;
            const a = angleTo(cx, cy, obj.x, obj.y) + 1024;
            gx = obj.x + Math.cos(a / FULL * 2 * Math.PI) * off;
            gy = obj.y + Math.sin(a / FULL * 2 * Math.PI) * off;
          } else { gx = cx; gy = cy; }
          // low-hp unit hangs back toward spawn side of the objective
          if (u.hp < u.maxHp * 0.32 && obj) { gx = (gx + spawn[0] * FP) / 2; gy = (gy + spawn[1] * FP) / 2; }
          const mv = moveOrder(u, gx, gy, o.tick, 1);
          order.steer = mv.steer; order.throttle = mv.throttle;
        }
        // dodge incoming artillery
        for (const inc of o.incoming || []) {
          if (dist(u.x, u.y, inc.x, inc.y) < FP * 4 && inc.ticks < 30) {
            order.throttle = FP; order.steer = FP; break;
          }
        }
      }
      // --- weapons ---
      if (canShoot && tgtD <= gun.maxRange) {
        // lead: contact velocity from heading+speed, shell travel time
        const vx = Math.cos(tgt.heading / FULL * 2 * Math.PI) * tgt.speed;
        const vy = Math.sin(tgt.heading / FULL * 2 * Math.PI) * tgt.speed;
        const travel = gun.shellSpeed > 0 ? tgtD / gun.shellSpeed : 0;
        const px = Math.round(tgt.x + vx * travel), py = Math.round(tgt.y + vy * travel);
        order.aimAt = [px, py];
        const aimed = Math.abs(angDiff(u.turret, angleTo(u.x, u.y, px, py))) <= Math.max(gun.aimTolerance, 14);
        if (u.reload === 0 && aimed && (u.ammo === -1 || u.ammo > 0) && lineClear(u.x, u.y, tgt.x, tgt.y, true))
          order.fire = [px, py];
      } else if (tgt && gun.mode === "direct") {
        order.aimAt = [tgt.x, tgt.y]; // pre-aim while closing
      }
      orders.push(order);
    });
    return { units: orders };
  },
};
