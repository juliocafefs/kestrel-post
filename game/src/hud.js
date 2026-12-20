// Instruments and screens: compass strip, speed/altitude tapes, a lit
// cockpit dashboard, minimap, and the title / pause / debrief panels.
import { RINGS, PADS, RUNWAY } from "./world.js";
import { objectiveTarget } from "./flight.js";
import { MISSIONS, gradeSortie, debriefLines } from "./missions.js";

const INK = "#f4ecd8";
const PANEL = "rgba(18,24,38,0.78)";
const AMBER = "#ffc440";

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = "rgba(244,236,216,0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

function headingDeg(plane) {
  let deg = (plane.heading * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return Math.round(deg);
}

export function drawHud(ctx, w, h, state, cameraMode) {
  const p = state.plane;
  ctx.textAlign = "center";
  // Compass strip across the top.
  panel(ctx, w / 2 - 210, 14, 420, 44, 10);
  const hdg = headingDeg(p);
  ctx.font = "bold 17px Georgia, serif";
  const base = Math.round(hdg / 15) * 15;
  for (let d = -60; d <= 60; d += 15) {
    const deg = (((base + d) % 360) + 360) % 360;
    const x = w / 2 + (base + d - hdg) * 3.1;
    const label = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S"
      : deg === 270 ? "W" : String(Math.round(deg / 10) % 36).padStart(2, "0");
    ctx.fillStyle = Math.abs(base + d - hdg) < 8 ? AMBER : "rgba(244,236,216,0.75)";
    ctx.fillText(label, x, 42);
    ctx.fillRect(x - 0.75, 47, 1.5, 7);
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 7, 14); ctx.lineTo(w / 2 + 7, 14); ctx.lineTo(w / 2, 24);
  ctx.fill();

  // Objective banner under the compass, with a bearing arrow.
  const obj = objectiveTarget(state);
  panel(ctx, w / 2 - 250, 66, 500, 40, 10);
  ctx.save();
  ctx.translate(w / 2 - 218, 86);
  ctx.rotate(obj.relativeBearing);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = "bold 18px Georgia, serif";
  ctx.textAlign = "left";
  const dist = obj.distance >= 1000
    ? `${(obj.distance / 1000).toFixed(1)} km`
    : `${Math.round(obj.distance)} m`;
  ctx.fillText(`${obj.label} · ${dist}`, w / 2 - 196, 93);
  ctx.textAlign = "right";
  ctx.fillStyle = AMBER;
  ctx.fillText(
    `${state.goalsDone}/${state.mission.goals} ${state.mission.goalLabel}`,
    w / 2 + 232, 93,
  );
  ctx.textAlign = "center";

  // Speed tape (left) and altitude tape (right), knots and feet for flavour.
  drawTape(ctx, 26, h / 2 - 130, "KT", Math.round(p.speed * 1.94), 10);
  drawTape(ctx, w - 96, h / 2 - 130, "FT", Math.round(p.y * 3.28), 100);

  // Score, clock, combo top-left; fuel and hull bars bottom-left.
  panel(ctx, 18, 14, 212, 74, 10);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText(`Score ${state.score}`, 34, 42);
  ctx.font = "16px Georgia, serif";
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60).toString().padStart(2, "0");
  ctx.fillText(`Time ${mins}:${secs}`, 34, 66);
  if (state.combo > 1) {
    ctx.fillStyle = AMBER;
    ctx.fillText(`Combo x${state.combo}`, 128, 66);
  }
  if (cameraMode !== "cockpit") {
    drawBar(ctx, 18, h - 86, 190, "FUEL", p.fuel, p.fuel < 18 ? "#e8543c" : "#7dd87d");
    drawBar(ctx, 18, h - 52, 190, "HULL", p.hull, p.hull < 35 ? "#e8543c" : "#8fc7e8");
  }
  // Throttle lever readout beside the bars.
  ctx.fillStyle = INK;
  ctx.font = "bold 14px Georgia, serif";
  ctx.textAlign = "left";
  if (cameraMode !== "cockpit") {
    ctx.fillText(`THR ${Math.round(p.throttle * 100)}%`, 224, h - 58);
    if (p.cargo > 0) ctx.fillText(`Parcels ${p.cargo} — Space drops`, 224, h - 82);
  }

  drawMinimap(ctx, w - 178, 14, 160, state);

  // Centre message, warnings.
  if (state.elapsed < state.messageUntil && state.message) {
    ctx.font = "bold 21px Georgia, serif";
    const tw = ctx.measureText(state.message).width;
    const my = cameraMode === "cockpit" ? h - 300 : h - 128;
    panel(ctx, w / 2 - tw / 2 - 20, my, tw + 40, 42, 10);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.fillText(state.message, w / 2, my + 28);
  }
  const warnings = [];
  if (p.stalled) warnings.push("STALL — nose down, add throttle");
  if (p.fuel <= 0) warnings.push("ENGINE OUT — glide to the strip");
  else if (p.fuel < 14) warnings.push("LOW FUEL");
  if (p.y < 55 && !p.onGround && p.sinkRate > 7) warnings.push("SINK RATE");
  warnings.forEach((text, i) => {
    ctx.font = "bold 20px Georgia, serif";
    const tw = ctx.measureText(text).width;
    panel(ctx, w / 2 - tw / 2 - 18, 118 + i * 40, tw + 36, 34, 8);
    ctx.fillStyle = (Math.floor(state.elapsed * 2.4) % 2 === 0) ? "#ff7a5c" : AMBER;
    ctx.textAlign = "center";
    ctx.fillText(text, w / 2, 142 + i * 40);
  });

  ctx.fillStyle = "rgba(244,236,216,0.8)";
  ctx.font = "14px Georgia, serif";
  ctx.textAlign = "right";
  ctx.fillText(
    cameraMode === "cockpit" ? "COCKPIT · C chase" : "CHASE · C cockpit",
    w - 18, h - 18,
  );
  ctx.textAlign = "center";
}

function drawTape(ctx, x, y, label, value, step) {
  panel(ctx, x, y, 70, 260, 10);
  ctx.textAlign = "center";
  ctx.font = "15px Georgia, serif";
  for (let i = -3; i <= 3; i++) {
    const v = Math.round((value + i * step) / step) * step;
    if (v < 0) continue;
    const yy = y + 130 - i * 30 - ((value % step) / step) * 30;
    ctx.fillStyle = i === 0 ? AMBER : "rgba(244,236,216,0.7)";
    ctx.font = i === 0 ? "bold 19px Georgia, serif" : "15px Georgia, serif";
    ctx.fillText(String(v), x + 35, yy + 5);
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 130); ctx.lineTo(x + 12, y + 122); ctx.lineTo(x + 12, y + 138);
  ctx.fill();
  ctx.font = "bold 13px Georgia, serif";
  ctx.fillStyle = INK;
  ctx.fillText(label, x + 35, y + 248);
}

function drawBar(ctx, x, y, w, label, value, colour) {
  panel(ctx, x, y, w, 26, 8);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(x + 52, y + 7, w - 62, 12);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 52, y + 7, (w - 62) * Math.max(0, Math.min(1, value / 100)), 12);
  ctx.fillStyle = INK;
  ctx.font = "bold 13px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 10, y + 18);
  ctx.textAlign = "center";
}

function drawMinimap(ctx, x, y, size, state) {
  panel(ctx, x, y, size, size, 12);
  const scale = size / 10500;
  const px = (wx) => x + size / 2 + wx * scale;
  const pz = (wz) => y + size / 2 + wz * scale;
  ctx.fillStyle = "rgba(120,190,220,0.5)";
  ctx.fillRect(x + 6, y + 6, size - 12, size - 12);
  // Islands as soft blobs, runway as a tick, objectives as dots.
  ctx.fillStyle = "rgba(120,180,105,0.95)";
  for (const [ix, iz, r] of [[0, 0, 1500], [-2600, -1900, 1300], [2500, -2300, 1150],
    [3100, 900, 1000], [-3000, 1500, 1250], [400, -4200, 1400], [-800, 3800, 1100]]) {
    ctx.beginPath();
    ctx.ellipse(px(ix), pz(iz), r * scale, r * scale * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#f4ecd8";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(px(RUNWAY.x), pz(RUNWAY.z - RUNWAY.length / 2));
  ctx.lineTo(px(RUNWAY.x), pz(RUNWAY.z + RUNWAY.length / 2));
  ctx.stroke();
  if (state.mission.id === "rings") {
    RINGS.forEach((ring, i) => {
      if (i < state.activeRing) return;
      ctx.fillStyle = i === state.activeRing ? AMBER : "rgba(255,196,64,0.55)";
      ctx.beginPath();
      ctx.arc(px(ring.x), pz(ring.z), i === state.activeRing ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (state.mission.id === "parcels") {
    for (const pad of PADS) {
      ctx.fillStyle = state.padsHit.has(pad.id) ? "#7dd87d" : "#ff9a4d";
      ctx.beginPath();
      ctx.arc(px(pad.x), pz(pad.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const p = state.plane;
  ctx.save();
  ctx.translate(px(p.x), pz(p.z));
  ctx.rotate(p.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = "bold 12px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("SHATTERED COAST", x + 10, y + 18);
  ctx.textAlign = "center";
}

export function drawCockpit(ctx, w, h, plane, time) {
  // Windshield frame, nose and a dashboard of lit brass-rimmed gauges.
  ctx.fillStyle = "#2b2118";
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.66);
  ctx.quadraticCurveTo(w * 0.5, h * 0.56, w, h * 0.66);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#54402a";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.66);
  ctx.quadraticCurveTo(w * 0.5, h * 0.56, w, h * 0.66);
  ctx.stroke();
  // Nose cowling and spinning prop ahead.
  ctx.fillStyle = "#c94f42";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.665, 92, 30, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,32,26,0.4)";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.63, 128, 20, Math.sin(plane.propAngle) * 0.1, 0, Math.PI * 2);
  ctx.stroke();
  // Side pillars.
  ctx.fillStyle = "#241b12";
  poly2(ctx, [[0, 0], [86, 0], [150, h * 0.68], [0, h * 0.72]]);
  poly2(ctx, [[w, 0], [w - 86, 0], [w - 150, h * 0.68], [w, h * 0.72]]);

  const gy = h * 0.845;
  gauge(ctx, w / 2 - 330, gy, 62, "ALT FT", Math.round(plane.y * 3.28),
    (plane.y * 3.28 % 1000) / 1000);
  gauge(ctx, w / 2 - 165, gy, 62, "SPEED KT", Math.round(plane.speed * 1.94),
    Math.min(1, plane.speed / 92));
  drawHorizon(ctx, w / 2, gy, 68, plane);
  gauge(ctx, w / 2 + 165, gy, 62, "HEADING", headingDeg(plane),
    headingDeg(plane) / 360);
  gauge(ctx, w / 2 + 330, gy, 62, "FUEL %", Math.round(plane.fuel),
    plane.fuel / 100, plane.fuel < 18);
  // Throttle quadrant and yoke.
  ctx.fillStyle = "#1c150f";
  ctx.roundRect(w / 2 + 452, gy - 58, 34, 116, 10);
  ctx.fill();
  ctx.fillStyle = "#e86a3c";
  const leverY = gy + 44 - plane.throttle * 88;
  ctx.beginPath(); ctx.arc(w / 2 + 469, leverY, 15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a6f4d";
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(w / 2 + 469, gy + 50); ctx.lineTo(w / 2 + 469, leverY); ctx.stroke();
  ctx.save();
  ctx.translate(w / 2, h * 0.99);
  ctx.rotate(plane.roll * 0.8);
  ctx.strokeStyle = "#171008";
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.arc(0, 0, 108, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.restore();
  // Warning lamps.
  const lamps = [
    ["STALL", plane.stalled, "#ff5040"],
    ["FUEL", plane.fuel < 14, "#ffb35c"],
    ["GEAR", plane.onGround, "#7dd87d"],
  ];
  lamps.forEach(([label, lit, colour], i) => {
    const x = w / 2 - 84 + i * 84;
    const y = h * 0.685;
    ctx.fillStyle = lit ? colour : "rgba(255,255,255,0.13)";
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = "bold 12px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x, y + 26);
  });
  void time;
}

function poly2(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function gauge(ctx, x, y, r, label, value, fraction, alarm = false) {
  ctx.fillStyle = "#141a26";
  ctx.strokeStyle = "#b08d57";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = "rgba(244,236,216,0.8)";
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
    ctx.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, fraction)) * Math.PI * 1.5;
  ctx.strokeStyle = alarm ? "#ff5040" : AMBER;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * (r - 16), y + Math.sin(a) * (r - 16));
  ctx.stroke();
  ctx.fillStyle = "#b08d57";
  ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = "bold 19px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(String(value), x, y + r * 0.52);
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillStyle = "rgba(244,236,216,0.8)";
  ctx.fillText(label, x, y + r * 0.52 + 18);
}

function drawHorizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 120;
  ctx.fillStyle = "#6fa8cf";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a6a44";
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "#b08d57";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 34, y); ctx.lineTo(x - 10, y); ctx.lineTo(x, y + 8);
  ctx.lineTo(x + 10, y); ctx.lineTo(x + 34, y);
  ctx.stroke();
  ctx.fillStyle = "rgba(244,236,216,0.85)";
  ctx.font = "bold 12px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("ATTITUDE", x, y + r * 0.72);
}

export function drawTitle(ctx, w, h, selected, best) {
  ctx.fillStyle = "rgba(10,16,28,0.26)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = AMBER;
  ctx.font = "bold 26px Georgia, serif";
  ctx.fillText("✦  THE SHATTERED COAST MAIL SERVICE  ✦", w / 2, 92);
  ctx.fillStyle = INK;
  ctx.font = "bold 92px Georgia, serif";
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.fillText("KESTREL POST", w / 2, 182);
  ctx.shadowBlur = 0;
  ctx.font = "italic 24px Georgia, serif";
  ctx.fillStyle = "#ffe9c4";
  ctx.fillText("Fly the little red mail plane. Mind the fuel, the wind and the hills.", w / 2, 224);
  // Mission cards.
  const cardW = 352;
  const cardH = 196;
  const y = 268;
  MISSIONS.forEach((mission, i) => {
    const x = w / 2 - (cardW * 3 + 36) / 2 + i * (cardW + 18);
    const active = i === selected;
    ctx.fillStyle = active ? "rgba(58,38,20,0.84)" : "rgba(16,24,40,0.76)";
    ctx.strokeStyle = active ? AMBER : "rgba(244,236,216,0.4)";
    ctx.lineWidth = active ? 3.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 16);
    ctx.fill(); ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = active ? AMBER : INK;
    ctx.font = "bold 25px Georgia, serif";
    ctx.fillText(mission.title, x + 24, y + 44);
    ctx.fillStyle = INK;
    ctx.font = "18px Georgia, serif";
    wrapText(ctx, mission.brief, x + 24, y + 80, cardW - 48, 25);
    ctx.fillStyle = "rgba(244,236,216,0.78)";
    ctx.font = "italic 16px Georgia, serif";
    wrapText(ctx, mission.detail, x + 24, y + 140, cardW - 48, 22);
    if (best[i]) {
      ctx.fillStyle = AMBER;
      ctx.font = "20px Georgia, serif";
      ctx.fillText("★".repeat(best[i]) + "☆".repeat(3 - best[i]), x + 24, y + cardH - 16);
    }
  });
  ctx.textAlign = "center";
  panel(ctx, w / 2 - 470, 492, 940, 128, 16);
  ctx.fillStyle = INK;
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText("Press 1–3 to choose a sortie · Enter to take off", w / 2, 532);
  ctx.font = "18px Georgia, serif";
  ctx.fillStyle = "rgba(244,236,216,0.9)";
  ctx.fillText("W/S throttle · ←/→ or A/D bank · ↑/↓ climb & dive · hold mouse to steer", w / 2, 566);
  ctx.fillText("Space drop parcel · B brake · C cockpit/chase · P pause · H help · M mute", w / 2, 594);
  return MISSIONS.map((_, i) => ({
    x: w / 2 - (cardW * 3 + 36) / 2 + i * (cardW + 18), y, w: cardW, h: cardH,
  }));
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawDebrief(ctx, w, h, state) {
  ctx.fillStyle = "rgba(10,16,28,0.55)";
  ctx.fillRect(0, 0, w, h);
  const stars = gradeSortie(state);
  panel(ctx, w / 2 - 360, 128, 720, 452, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = state.finished ? AMBER : "#ff9a7a";
  ctx.font = "bold 52px Georgia, serif";
  ctx.fillText(
    state.finished ? "SORTIE COMPLETE" : "SORTIE OVER",
    w / 2, 204,
  );
  ctx.font = "italic 22px Georgia, serif";
  ctx.fillStyle = INK;
  ctx.fillText(state.mission.title, w / 2, 240);
  ctx.font = "54px Georgia, serif";
  ctx.fillStyle = AMBER;
  ctx.fillText("★".repeat(stars) + "☆".repeat(3 - stars), w / 2, 306);
  ctx.font = "21px Georgia, serif";
  ctx.fillStyle = INK;
  debriefLines(state).forEach((line, i) => {
    ctx.fillText(line, w / 2, 356 + i * 36);
  });
  if (state.bonusNote && state.finished) {
    ctx.font = "italic 17px Georgia, serif";
    ctx.fillStyle = "rgba(244,236,216,0.85)";
    ctx.fillText(state.bonusNote, w / 2, 356 + debriefLines(state).length * 36);
  }
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillStyle = AMBER;
  ctx.fillText("Enter — fly it again      Esc — back to the hangar", w / 2, 548);
}

export function drawPause(ctx, w, h, help) {
  ctx.fillStyle = "rgba(10,16,28,0.6)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 340, 150, 680, 420, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = AMBER;
  ctx.font = "bold 48px Georgia, serif";
  ctx.fillText(help ? "PILOT'S NOTES" : "PAUSED", w / 2, 224);
  ctx.fillStyle = INK;
  ctx.font = "20px Georgia, serif";
  const lines = [
    "W / S — throttle up and down (watch the fuel gauge)",
    "← → or A / D — bank to turn · ↑ climb · ↓ dive",
    "Hold the mouse and move it to steer gently",
    "Space — drop a parcel · B — wheel brake on the ground",
    "C — cockpit or chase camera · P — pause · R — restart",
    "Land slow and level on the home strip to refuel,",
    "repair the canvas and reload parcels between legs.",
    "Too slow and she stalls; too steep and the hills object.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, 282 + i * 34));
  ctx.fillStyle = AMBER;
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText("P or Esc — back to the sky", w / 2, 540);
}
