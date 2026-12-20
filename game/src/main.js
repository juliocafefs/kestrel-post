// Kestrel Post — boot, screens and the main loop.
// Screens: title (orbiting the parked Kestrel) → flying → debrief,
// with pause/help over the top. ?shot=cover|title|landing|parcel|debrief
// poses the aeroplane for the maker's screenshots; it is the same render.
import { buildScenery, RINGS, PADS } from "./world.js";
import { MISSIONS } from "./missions.js";
import { newSortie, stepFlight } from "./flight.js";
import {
  SKIES, makeCamera, drawSky, drawTerrain, drawRunway,
  drawScenery, drawObjectives, drawKestrel,
} from "./render.js";
import { drawHud, drawCockpit, drawTitle, drawDebrief, drawPause } from "./hud.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;
const input = createInput(canvas);
const audio = createAudio();
const scenery = buildScenery();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

const game = {
  screen: "title",
  selected: 0,
  state: newSortie(MISSIONS[0]),
  camera: "chase",
  paused: false,
  help: false,
  time: 0,
  best: [0, 0, 0],
  cardRects: [],
  endTimer: 0,
};
try {
  const saved = JSON.parse(localStorage.getItem("kestrel-post-best") || "[]");
  if (Array.isArray(saved)) game.best = saved.slice(0, 3);
} catch { /* private mode: stars simply do not persist */ }

function startSortie(index) {
  game.selected = index;
  game.state = newSortie(MISSIONS[index]);
  game.screen = "flying";
  game.paused = false;
  game.help = false;
  game.endTimer = 0;
  audio.unlock();
}

function poseForShot(name) {
  // Deterministic poses so the four screenshots show the game at its best.
  if (name === "title") {
    game.screen = "title";
    game.selected = 0;
    game.state = newSortie(MISSIONS[0]);
    Object.assign(game.state.plane, {
      x: 420, y: 185, z: 520, heading: -0.62, pitch: 0.03, roll: 0.2,
      speed: 50, throttle: 0.64,
    });
    game.time = 14;
    return;
  }
  if (name === "landing") {
    game.state = newSortie(MISSIONS[2]);
    Object.assign(game.state.plane, {
      x: 6, y: 56, z: 620, heading: 0.03, pitch: -0.055, roll: 0.06,
      speed: 38, throttle: 0.34, fuel: 31, hull: 96,
    });
    game.state.elapsed = 96;
    game.state.score = 420;
    game.state.message = "Runway 36 ahead — gentle now, mind the crosswind.";
    game.state.messageUntil = 999;
    game.camera = "cockpit";
  } else if (name === "parcel") {
    game.state = newSortie(MISSIONS[1]);
    Object.assign(game.state.plane, {
      x: PADS[0].x - 130, y: 185, z: PADS[0].z + 540, heading: -0.05,
      pitch: 0.02, roll: -0.18, speed: 41, throttle: 0.58, fuel: 78, cargo: 3,
    });
    game.state.elapsed = 74;
    game.state.score = 260;
    game.state.goalsDone = 1;
    game.state.padsHit = new Set([3]);
    game.state.parcels = [{
      x: PADS[0].x - 34, y: 112, z: PADS[0].z + 210,
      vx: 0, vy: -7, vz: 0, landed: false, hit: false,
    }];
    game.state.message = "Parcel away! Home Village green below.";
    game.state.messageUntil = 999;
    game.camera = "chase";
  } else if (name === "debrief") {
    game.state = newSortie(MISSIONS[0]);
    Object.assign(game.state.plane, {
      x: RINGS[7].x + 160, y: 210, z: RINGS[7].z + 420, heading: -0.35,
      pitch: 0.05, roll: 0.22, speed: 54, throttle: 0.66, fuel: 42, hull: 88,
    });
    game.state.elapsed = 188;
    game.state.score = 2140;
    game.state.bestCombo = 4;
    game.state.goalsDone = 8;
    game.state.activeRing = 8;
    game.state.finished = true;
    game.state.bonusNote = "Completion 500 · time bonus 88 · care bonus 260";
    game.screen = "debrief";
    game.camera = "chase";
    return;
  } else {
    // cover: dawn, first golden ring dead ahead, coast and runway below.
    game.state = newSortie(MISSIONS[0]);
    Object.assign(game.state.plane, {
      x: 26, y: 154, z: -545, heading: -0.06, pitch: 0.045, roll: 0.14,
      speed: 52, throttle: 0.68, fuel: 92, hull: 100,
    });
    game.state.elapsed = 23;
    game.state.score = 0;
    game.state.message = "Thread the golden rings — first one dead ahead.";
    game.state.messageUntil = 999;
    game.camera = "chase";
  }
  game.screen = "flying";
  game.time = 30;
}
if (shot) poseForShot(shot);

function handleKeys() {
  const anyKey = ["Enter", "Digit1", "Digit2", "Digit3", "KeyC", "KeyP",
    "KeyR", "KeyH", "KeyM", "Escape", "MouseClick"];
  const hit = {};
  for (const code of anyKey) hit[code] = input.take(code);
  if (Object.values(hit).some(Boolean)) audio.unlock();
  if (hit.KeyM) {
    const muted = audio.toggleMute();
    game.state.message = muted ? "Sound off." : "Sound on.";
    game.state.messageUntil = game.state.elapsed + 2.5;
  }
  if (game.screen === "title") {
    if (hit.Digit1) game.selected = 0;
    if (hit.Digit2) game.selected = 1;
    if (hit.Digit3) game.selected = 2;
    if (hit.MouseClick && input.mouse.px !== undefined) {
      const i = game.cardRects.findIndex((r) =>
        input.mouse.px >= r.x && input.mouse.px <= r.x + r.w
        && input.mouse.py >= r.y && input.mouse.py <= r.y + r.h);
      if (i >= 0) {
        if (i === game.selected) startSortie(i);
        else game.selected = i;
      }
    }
    if (hit.Enter) startSortie(game.selected);
    return;
  }
  if (game.screen === "debrief") {
    if (hit.Enter) startSortie(game.selected);
    if (hit.Escape) {
      game.screen = "title";
      game.state = newSortie(MISSIONS[game.selected]);
      Object.assign(game.state.plane, {
        x: 420, y: 185, z: 520, heading: -0.62, pitch: 0.03, roll: 0.2,
        speed: 50, throttle: 0.64,
      });
    }
    return;
  }
  // flying
  if (hit.KeyC) game.camera = game.camera === "chase" ? "cockpit" : "chase";
  if (hit.KeyP) game.paused = !game.paused;
  if (hit.KeyH) { game.help = !game.help; game.paused = game.help; }
  if (hit.Escape && game.paused) { game.paused = false; game.help = false; }
  if (hit.KeyR) startSortie(game.selected);
}

function update(dt) {
  game.time += dt;
  handleKeys();
  const state = game.state;
  // Clouds and ships keep living on every screen.
  for (const cloud of scenery.clouds) {
    cloud.x += cloud.drift * dt;
    if (cloud.x > 5800) cloud.x = -5800;
  }
  for (const ship of scenery.ships) {
    ship.x += Math.sin(ship.heading) * ship.speed * dt;
    ship.z -= Math.cos(ship.heading) * ship.speed * dt;
    if (Math.hypot(ship.x, ship.z) > 5200) ship.heading += Math.PI;
  }
  if (game.screen === "title" && !shot) {
    // The Kestrel circles Home Island behind the title cards.
    const p = state.plane;
    p.heading += dt * 0.055;
    p.roll = 0.2;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z -= Math.cos(p.heading) * p.speed * dt;
    p.propAngle += dt * 40;
  }
  if (game.screen !== "flying" || game.paused || shot) {
    audio.update(state.plane, false);
    return;
  }
  const controls = input.read();
  const events = [];
  if (!state.finished && !state.crashed) {
    stepFlight(state, controls, dt, events);
  } else {
    // Let her settle, then show the debrief.
    state.plane.speed = Math.max(0, state.plane.speed - dt * 14);
    state.elapsed += dt;
    game.endTimer += dt;
    if (game.endTimer > 1.6) {
      game.screen = "debrief";
      const stars = state.finished
        ? (state.plane.fuel > 18 && state.plane.hull > 55
          ? (state.elapsed <= state.mission.parTime ? 3 : 2) : 1)
        : 0;
      if (stars > (game.best[game.selected] || 0)) {
        game.best[game.selected] = stars;
        try { localStorage.setItem("kestrel-post-best", JSON.stringify(game.best)); } catch { /* ignore */ }
      }
    }
  }
  input.drainDrop();
  for (const event of events) audio.event(event);
  audio.update(state.plane, game.screen === "flying" && !state.crashed);
}

function render() {
  const state = game.state;
  const sky = SKIES[state.mission.sky];
  const mode = game.screen === "title" ? "chase" : game.camera;
  const cam = makeCamera(state.plane, mode, game.time);
  drawSky(ctx, W, H, sky, cam);
  const project = drawTerrain(ctx, W, H, cam, sky);
  drawRunway(ctx, project, game.time);
  drawScenery(ctx, project, scenery, cam, game.time, sky);
  if (game.screen !== "title") drawObjectives(ctx, project, state, game.time);
  if (mode === "chase") {
    drawKestrel(ctx, W, H, state.plane, game.time);
  }
  if (game.screen === "flying" || game.screen === "debrief") {
    if (game.camera === "cockpit") drawCockpit(ctx, W, H, state.plane, game.time);
    drawHud(ctx, W, H, state, game.camera);
  }
  if (game.screen === "title") {
    game.cardRects = drawTitle(ctx, W, H, game.selected, game.best);
  }
  if (game.screen === "debrief") drawDebrief(ctx, W, H, state);
  if (game.paused && game.screen === "flying") drawPause(ctx, W, H, game.help);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for the maker's screenshot and play-test scripts.
window.__kestrel = game;
