// A small hand-rolled 3D renderer on a 2D canvas: projected terrain tiles,
// billboard scenery, glowing rings and a vector-drawn Kestrel. No assets.
import { terrainHeight, RUNWAY, RINGS, PADS } from "./world.js";

export const SKIES = {
  dawn: {
    top: "#2e4a7a", mid: "#7fa8c9", horizon: "#f6c177", sun: "#ffd9a0",
    sunAzimuth: 0.7, sunHeight: 0.16, fog: [246, 193, 119], sea: "#2c5d7c",
    ambient: 0.92,
  },
  noon: {
    top: "#2f6fb4", mid: "#79b4dd", horizon: "#dceef7", sun: "#fff6d8",
    sunAzimuth: 2.4, sunHeight: 0.62, fog: [220, 238, 247], sea: "#2a6b8f",
    ambient: 1,
  },
  dusk: {
    top: "#232946", mid: "#5d4a72", horizon: "#e88ca0", sun: "#ffb37a",
    sunAzimuth: -0.9, sunHeight: 0.08, fog: [196, 130, 140], sea: "#274b63",
    ambient: 0.8,
  },
};

export function makeCamera(plane, mode, time) {
  if (mode === "cockpit") {
    return {
      x: plane.x, y: plane.y + 1.6, z: plane.z,
      heading: plane.heading, pitch: plane.pitch - 0.02, roll: plane.roll,
    };
  }
  if (mode === "orbit") {
    // Title-screen camera: a slow circle around the parked Kestrel.
    const a = time * 0.07;
    return {
      x: plane.x + Math.sin(a) * 95, y: plane.y + 34, z: plane.z + Math.cos(a) * 95,
      heading: Math.atan2(plane.x - (plane.x + Math.sin(a) * 95),
        -((plane.z) - (plane.z + Math.cos(a) * 95))),
      pitch: -0.22, roll: 0,
    };
  }
  const back = 30;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y + 10.5,
    z: plane.z + Math.cos(plane.heading) * back,
    heading: plane.heading,
    pitch: plane.pitch * 0.55 - 0.085,
    roll: plane.roll * 0.72,
  };
}

export function projector(cam, width, height) {
  const focal = height * 0.92;
  const sinH = Math.sin(cam.heading);
  const cosH = Math.cos(cam.heading);
  const sinP = Math.sin(cam.pitch);
  const cosP = Math.cos(cam.pitch);
  const sinR = Math.sin(cam.roll);
  const cosR = Math.cos(cam.roll);
  return function project(x, y, z) {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    const right = dx * cosH + dz * sinH;
    const fwd = dx * sinH - dz * cosH;
    const up = dy * cosP - fwd * sinP;
    const depth = dy * sinP + fwd * cosP;
    if (depth < 2.5) return null;
    let sx = (right / depth) * focal;
    let sy = -(up / depth) * focal;
    const rx = sx * cosR - sy * sinR;
    const ry = sx * sinR + sy * cosR;
    return {
      x: width / 2 + rx,
      y: height / 2 + ry,
      depth,
      scale: focal / depth,
    };
  };
}

function mixFog(rgb, fog, amount) {
  const a = Math.min(1, Math.max(0, amount));
  return `rgb(${Math.round(rgb[0] + (fog[0] - rgb[0]) * a)},${
    Math.round(rgb[1] + (fog[1] - rgb[1]) * a)},${
    Math.round(rgb[2] + (fog[2] - rgb[2]) * a)})`;
}

function tileColour(h, slope, checker, sky) {
  let rgb;
  if (h < -14) rgb = [30, 82, 110];
  else if (h < -3) rgb = [44, 112, 140];
  else if (h < 1.5) rgb = [86, 156, 168];
  else if (h < 7) rgb = [222, 199, 143]; // sand
  else if (h < 60) rgb = checker ? [104, 158, 82] : [92, 146, 74];
  else if (h < 130) rgb = checker ? [74, 128, 70] : [64, 116, 64];
  else if (h < 210) rgb = [96, 104, 78];
  else if (h < 285) rgb = [128, 122, 112];
  else rgb = [238, 240, 244]; // snow caps
  if (slope > 0.55 && h > 7) rgb = [118, 106, 94]; // bare rock faces
  const a = sky.ambient;
  return [rgb[0] * a, rgb[1] * a, rgb[2] * a];
}

export function drawSky(ctx, w, h, sky, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.52, sky.mid);
  grad.addColorStop(0.78, sky.horizon);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun disc with a halo, placed by azimuth relative to the camera heading.
  let rel = sky.sunAzimuth - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.5) {
    const sx = w / 2 + Math.tan(rel) * h * 0.92;
    const sy = h / 2 - Math.tan(sky.sunHeight - cam.pitch) * h * 0.92;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    halo.addColorStop(0, sky.sun);
    halo.addColorStop(0.18, "rgba(255,217,160,0.55)");
    halo.addColorStop(1, "rgba(255,217,160,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.fillStyle = sky.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTerrain(ctx, w, h, cam, sky) {
  const project = projector(cam, w, h);
  const step = 150;
  const range = 3300;
  const cx = Math.round(cam.x / step) * step;
  const cz = Math.round(cam.z / step) * step;
  const tiles = [];
  for (let gx = cx - range; gx < cx + range; gx += step) {
    for (let gz = cz - range; gz < cz + range; gz += step) {
      const mx = gx + step / 2;
      const mz = gz + step / 2;
      const dist = Math.hypot(mx - cam.x, mz - cam.z);
      if (dist > range) continue;
      const corners = [
        [gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step],
      ].map(([x, z]) => {
        const th = terrainHeight(x, z);
        return { x, z, th, p: project(x, Math.max(th, 0), z) };
      });
      if (corners.some((c) => !c.p)) continue;
      const avgH = corners.reduce((s, c) => s + c.th, 0) / 4;
      const slope = Math.max(...corners.map((c) => c.th))
        - Math.min(...corners.map((c) => c.th));
      tiles.push({ corners, avgH, slope, dist, checker: ((gx / step + gz / step) & 1) === 0 });
    }
  }
  tiles.sort((a, b) => b.dist - a.dist);
  for (const tile of tiles) {
    const fogAmount = Math.pow(tile.dist / range, 1.6) * 0.88;
    ctx.fillStyle = mixFog(
      tileColour(tile.avgH, tile.slope / step, tile.checker, sky), sky.fog, fogAmount,
    );
    ctx.beginPath();
    tile.corners.forEach((c, i) => {
      if (i === 0) ctx.moveTo(c.p.x, c.p.y);
      else ctx.lineTo(c.p.x, c.p.y);
    });
    ctx.closePath();
    ctx.fill();
  }
  return project;
}

function poly(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
}

export function drawRunway(ctx, project, time) {
  const { x, z, length, width, elevation } = RUNWAY;
  const y = elevation + 0.6;
  const corners = [
    project(x - width / 2, y, z - length / 2),
    project(x + width / 2, y, z - length / 2),
    project(x + width / 2, y, z + length / 2),
    project(x - width / 2, y, z + length / 2),
  ];
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, "#4a4d52");
  // Threshold bars and centreline dashes.
  ctx.strokeStyle = "rgba(245,242,230,0.92)";
  for (let i = -4; i <= 4; i++) {
    const a = project(x + i * 4.6, y + 0.2, z - length / 2 + 26);
    const b = project(x + i * 4.6, y + 0.2, z - length / 2 + 66);
    if (a && b) {
      ctx.lineWidth = Math.max(1, a.scale * 2.4);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  for (let d = -length / 2 + 110; d < length / 2 - 40; d += 64) {
    const a = project(x, y + 0.2, z + d);
    const b = project(x, y + 0.2, z + d + 34);
    if (a && b) {
      ctx.lineWidth = Math.max(1, a.scale * 1.8);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Edge lights, amber and alive.
  for (let d = -length / 2; d <= length / 2; d += 62) {
    for (const side of [-1, 1]) {
      const p = project(x + side * (width / 2 + 4), y + 1.5, z + d);
      if (!p) continue;
      const blink = 0.65 + 0.35 * Math.sin(time * 3 + d * 0.05);
      ctx.fillStyle = `rgba(255,190,80,${blink})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 1.1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Windsock beside the threshold.
  const poleBase = project(x + 52, elevation, z + length / 2 - 60);
  const poleTop = project(x + 52, elevation + 17, z + length / 2 - 60);
  if (poleBase && poleTop) {
    ctx.strokeStyle = "#e8e2d0";
    ctx.lineWidth = Math.max(1, poleBase.scale * 0.8);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const flutter = Math.sin(time * 5) * poleTop.scale * 2;
    poly(ctx, [
      poleTop,
      { x: poleTop.x + poleTop.scale * 13, y: poleTop.y + flutter + poleTop.scale * 1.6 },
      { x: poleTop.x + poleTop.scale * 13, y: poleTop.y + flutter + poleTop.scale * 4.6 },
      { x: poleTop.x, y: poleTop.y + poleTop.scale * 3.4 },
    ], "#e86a3c");
  }
}

export function drawScenery(ctx, project, scenery, cam, time, sky) {
  const items = [];
  const push = (x, y, z, draw) => {
    const dist = Math.hypot(x - cam.x, z - cam.z);
    if (dist > 3400) return;
    const p = project(x, y, z);
    if (p) items.push({ dist, p, draw });
  };
  for (const tree of scenery.trees) {
    push(tree.x, tree.y, tree.z, (p) => {
      const s = p.scale;
      const hgt = tree.size * s;
      if (hgt < 2) return;
      ctx.fillStyle = "#5a4230";
      ctx.fillRect(p.x - s * 0.7, p.y - hgt * 0.24, s * 1.4, hgt * 0.24);
      const green = tree.tone > 0.5 ? "#2f6b3a" : "#3c7d44";
      poly(ctx, [
        { x: p.x, y: p.y - hgt },
        { x: p.x - hgt * 0.34, y: p.y - hgt * 0.18 },
        { x: p.x + hgt * 0.34, y: p.y - hgt * 0.18 },
      ], green);
      poly(ctx, [
        { x: p.x, y: p.y - hgt * 1.18 },
        { x: p.x - hgt * 0.24, y: p.y - hgt * 0.52 },
        { x: p.x + hgt * 0.24, y: p.y - hgt * 0.52 },
      ], tree.tone > 0.5 ? "#38804a" : "#478f52");
    });
  }
  for (const house of scenery.houses) {
    push(house.x, house.y, house.z, (p) => {
      const s = p.scale;
      const wdt = house.w * s;
      const hgt = house.w * 0.62 * s;
      if (wdt < 2) return;
      ctx.fillStyle = house.tone > 0.5 ? "#e8dcc2" : "#d9c9a8";
      ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
      poly(ctx, [
        { x: p.x - wdt * 0.58, y: p.y - hgt },
        { x: p.x, y: p.y - hgt * 1.55 },
        { x: p.x + wdt * 0.58, y: p.y - hgt },
      ], house.tone > 0.4 ? "#a44a38" : "#7c4a3a");
      ctx.fillStyle = "rgba(255,214,120,0.95)";
      ctx.fillRect(p.x - wdt * 0.28, p.y - hgt * 0.62, wdt * 0.16, hgt * 0.24);
      ctx.fillRect(p.x + wdt * 0.12, p.y - hgt * 0.62, wdt * 0.16, hgt * 0.24);
    });
  }
  const lh = scenery.lighthouse;
  push(lh.x, lh.y, lh.z, (p) => {
    const s = p.scale;
    const hgt = 74 * s;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? "#c8433c" : "#f2ead8";
      const wdt = (15 - i * 1.4) * s;
      ctx.fillRect(p.x - wdt / 2, p.y - hgt * (i + 1) / 5, wdt, hgt / 5);
    }
    const lampY = p.y - hgt - 5 * s;
    ctx.fillStyle = "#ffd977";
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(2, 4.5 * s), 0, Math.PI * 2); ctx.fill();
    const sweep = Math.sin(time * 0.8) * 260 * s;
    const beam = ctx.createLinearGradient(p.x, lampY, p.x + sweep, lampY + 30 * s);
    beam.addColorStop(0, "rgba(255,230,160,0.4)");
    beam.addColorStop(1, "rgba(255,230,160,0)");
    ctx.fillStyle = beam;
    poly(ctx, [
      { x: p.x, y: lampY },
      { x: p.x + sweep, y: lampY - 16 * s },
      { x: p.x + sweep, y: lampY + 44 * s },
    ], beam);
  });
  for (const ship of scenery.ships) {
    push(ship.x, 0, ship.z, (p) => {
      const s = p.scale;
      if (46 * s < 3) return;
      poly(ctx, [
        { x: p.x - 34 * s, y: p.y }, { x: p.x + 38 * s, y: p.y },
        { x: p.x + 26 * s, y: p.y + 8 * s }, { x: p.x - 24 * s, y: p.y + 8 * s },
      ], "#6b4a3a");
      ctx.fillStyle = "#f2ead8";
      ctx.fillRect(p.x - 12 * s, p.y - 13 * s, 24 * s, 13 * s);
      poly(ctx, [
        { x: p.x + 16 * s, y: p.y - 34 * s },
        { x: p.x + 16 * s, y: p.y - 4 * s },
        { x: p.x + 32 * s, y: p.y - 4 * s },
      ], "rgba(250,246,235,0.95)");
    });
  }
  items.sort((a, b) => b.dist - a.dist);
  for (const item of items) item.draw(item.p);
  // Clouds last among scenery: soft billboards drifting on the breeze.
  for (const cloud of scenery.clouds) {
    const p = project(cloud.x, cloud.y, cloud.z);
    if (!p || p.depth > 5200) continue;
    const wdt = cloud.size * p.scale;
    ctx.fillStyle = sky.ambient < 0.9 ? "rgba(240,214,220,0.42)" : "rgba(255,255,255,0.5)";
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.34, 0.08, 0.36], [0.36, 0.06, 0.4], [0.05, -0.14, 0.34]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * wdt, p.y + oy * wdt * 0.4, r * wdt, r * wdt * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawObjectives(ctx, project, state, time) {
  if (state.mission.id === "rings") {
    RINGS.forEach((ring, i) => {
      if (i < state.activeRing) return;
      const p = project(ring.x, ring.y, ring.z);
      if (!p) return;
      const active = i === state.activeRing;
      const r = ring.radius * p.scale;
      const pulse = active ? 1 + Math.sin(time * 4) * 0.045 : 1;
      ctx.strokeStyle = active ? "rgba(255,196,64,0.28)" : "rgba(255,196,64,0.12)";
      ctx.lineWidth = Math.max(2, r * 0.22);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = active ? "#ffc440" : "rgba(255,214,120,0.55)";
      ctx.lineWidth = Math.max(1.6, r * 0.07);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
      // Lanterns strung around the active ring.
      if (active) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + time * 0.4;
          ctx.fillStyle = "#ffe9a8";
          ctx.beginPath();
          ctx.arc(p.x + Math.cos(a) * r * pulse, p.y + Math.sin(a) * r * pulse,
            Math.max(1.6, r * 0.05), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }
  if (state.mission.id === "parcels") {
    for (const pad of PADS) {
      const done = state.padsHit.has(pad.id);
      const pts = [];
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const x = pad.x + Math.cos(a) * pad.radius;
        const z = pad.z + Math.sin(a) * pad.radius;
        pts.push(project(x, Math.max(terrainHeight(x, z), 0) + 1.2, z));
      }
      if (pts.some((p) => !p)) continue;
      ctx.strokeStyle = done ? "rgba(120,220,140,0.9)" : "rgba(255,150,70,0.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      const beacon = project(pad.x, pad.y + 90 + Math.sin(time * 2.4) * 8, pad.z);
      const base = project(pad.x, pad.y + 2, pad.z);
      if (beacon && base && !done) {
        ctx.strokeStyle = "rgba(255,170,90,0.5)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(beacon.x, beacon.y); ctx.stroke();
        ctx.fillStyle = "#ffb35c";
        ctx.beginPath(); ctx.arc(beacon.x, beacon.y, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Falling parcels with little canopies.
  for (const parcel of state.parcels) {
    const p = project(parcel.x, parcel.y, parcel.z);
    if (!p) continue;
    const s = Math.max(2.2, p.scale * 2.4);
    if (!parcel.landed) {
      ctx.fillStyle = parcel.hit ? "#7dd87d" : "#e86a3c";
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.7, s * 1.5, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(40,30,20,0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x - s * 1.5, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
      ctx.moveTo(p.x + s * 1.5, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.fillStyle = "#b07a45";
    ctx.fillRect(p.x - s * 0.7, p.y - s * 0.5, s * 1.4, s);
    ctx.strokeStyle = "#7c5327";
    ctx.strokeRect(p.x - s * 0.7, p.y - s * 0.5, s * 1.4, s);
  }
}

export function drawKestrel(ctx, w, h, plane, time) {
  // Chase view: the Kestrel from behind-above, banking with the pilot.
  const cx = w / 2;
  const cy = h * 0.62 + Math.sin(time * 2.1) * 3 - plane.pitch * 46;
  const span = 384;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  const wingY = 6 + Math.abs(plane.roll) * 10;
  // Tailplane and fin.
  poly(ctx, [{ x: -74, y: 34 }, { x: 74, y: 34 }, { x: 58, y: 48 }, { x: -58, y: 48 }], "#b8433a");
  poly(ctx, [{ x: -7, y: 40 }, { x: 7, y: 40 }, { x: 4, y: -6 }, { x: -10, y: 2 }], "#c94f42");
  ctx.fillStyle = "#f2ead8";
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("KP", 0, 26);
  // Main wing with cream tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-span / 2, 0, span / 2, 0);
  wingGrad.addColorStop(0, "#a83a32");
  wingGrad.addColorStop(0.5, "#d4574a");
  wingGrad.addColorStop(1, "#a83a32");
  poly(ctx, [
    { x: -span / 2, y: wingY + 16 }, { x: -span / 2 + 26, y: wingY - 8 },
    { x: -34, y: wingY - 16 }, { x: 34, y: wingY - 16 },
    { x: span / 2 - 26, y: wingY - 8 }, { x: span / 2, y: wingY + 16 },
    { x: span / 2 - 40, y: wingY + 26 }, { x: -span / 2 + 40, y: wingY + 26 },
  ], wingGrad);
  ctx.fillStyle = "#f2ead8";
  ctx.fillRect(-span / 2, wingY + 2, 30, 13);
  ctx.fillRect(span / 2 - 30, wingY + 2, 30, 13);
  ctx.strokeStyle = "rgba(90,30,26,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-span / 2 + 44, wingY + 18); ctx.lineTo(-70, wingY + 12);
  ctx.moveTo(span / 2 - 44, wingY + 18); ctx.lineTo(70, wingY + 12);
  ctx.stroke();
  // Navigation lights: port red, starboard green, strobe white.
  const strobe = (time % 1.1) < 0.09;
  ctx.fillStyle = "#ff5040";
  ctx.beginPath(); ctx.arc(-span / 2 + 6, wingY + 8, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#40e070";
  ctx.beginPath(); ctx.arc(span / 2 - 6, wingY + 8, 5, 0, Math.PI * 2); ctx.fill();
  if (strobe) {
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath(); ctx.arc(0, 46, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Fuselage, spine stripe and canopy glass.
  const bodyGrad = ctx.createLinearGradient(-30, 0, 30, 0);
  bodyGrad.addColorStop(0, "#e3d5b8");
  bodyGrad.addColorStop(0.5, "#f7efdb");
  bodyGrad.addColorStop(1, "#d9c8a4");
  poly(ctx, [
    { x: -17, y: 44 }, { x: -26, y: -6 }, { x: -15, y: -58 },
    { x: 0, y: -72 }, { x: 15, y: -58 }, { x: 26, y: -6 }, { x: 17, y: 44 },
  ], bodyGrad);
  ctx.fillStyle = "#c94f42";
  ctx.fillRect(-4, -66, 8, 104);
  const glass = ctx.createLinearGradient(-14, -52, 14, -14);
  glass.addColorStop(0, "#bfe3f2");
  glass.addColorStop(0.55, "#5d8fb0");
  glass.addColorStop(1, "#33566e");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -32, 15, 23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a6f4d";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.ellipse(-5, -40, 4.5, 9, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // Parcel slung under the belly on delivery sorties.
  if (plane.cargo > 0) {
    ctx.fillStyle = "#b07a45";
    ctx.fillRect(-15, 22, 30, 20);
    ctx.strokeStyle = "#7c5327";
    ctx.lineWidth = 2;
    ctx.strokeRect(-15, 22, 30, 20);
    ctx.beginPath();
    ctx.moveTo(-15, 32); ctx.lineTo(15, 32);
    ctx.moveTo(0, 22); ctx.lineTo(0, 42);
    ctx.stroke();
  }
  // Propeller blur ahead of the nose.
  ctx.strokeStyle = "rgba(50,42,36,0.35)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(0, -76, 58, 11, Math.sin(plane.propAngle) * 0.12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#4a3626";
  ctx.beginPath(); ctx.arc(0, -74, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
