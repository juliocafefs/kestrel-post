// Flight model and sortie state. Arcade-honest: throttle, pitch and bank
// trade against each other, fuel and hull turn every sortie into decisions.
import { terrainHeight, onRunway, RUNWAY, RINGS, PADS } from "./world.js";

export function newPlane(mission) {
  const s = mission.start;
  return {
    x: s.x, y: s.y, z: s.z,
    heading: s.heading, pitch: 0, roll: 0,
    speed: s.speed, throttle: s.throttle,
    fuel: mission.fuel, hull: 100,
    cargo: mission.id === "parcels" ? PADS.length : 0,
    onGround: false, stalled: false, propAngle: 0,
    sinkRate: 0, windX: 0, windZ: 0,
  };
}

export function newSortie(mission) {
  return {
    mission,
    plane: newPlane(mission),
    elapsed: 0,
    score: 0,
    combo: 1,
    bestCombo: 1,
    goalsDone: 0,
    activeRing: 0,
    padsHit: new Set(),
    parcels: [], // falling parcels {x,y,z,vx,vy,vz,landed,hit}
    finished: false,
    crashed: false,
    crashReason: "",
    touchdown: null,
    message: mission.brief,
    messageUntil: 6,
    refuelNote: 0,
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function stepFlight(state, input, dt, events) {
  const p = state.plane;
  const mission = state.mission;
  state.elapsed += dt;

  // --- controls -----------------------------------------------------------
  if (input.throttleUp) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  const authority = clamp(p.speed / 42, 0.25, 1.25);
  const targetRoll = clamp(input.bank, -1, 1) * 1.05;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2 * authority);
  const targetPitch = clamp(input.climb, -1, 1) * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.4 * authority);

  // --- wind (mission 3 gusts; a gentle sea breeze elsewhere) -------------
  const w = mission.wind || { from: 0.4, strength: 2.5, gust: 1 };
  const gust = Math.sin(state.elapsed * 0.7) * 0.6 + Math.sin(state.elapsed * 1.9) * 0.4;
  const windSpeed = Math.max(0, w.strength + gust * w.gust);
  p.windX = Math.sin(w.from) * windSpeed;
  p.windZ = -Math.cos(w.from) * windSpeed;

  // --- energy: engine vs drag vs gravity along the flight path ------------
  const engine = p.fuel > 0 ? p.throttle * 15.5 : 0;
  const drag = 0.0038 * p.speed * p.speed + Math.abs(p.roll) * 2.2;
  const gravityAlongPath = -Math.sin(p.pitch) * 9.8;
  p.speed = clamp(p.speed + (engine - drag + gravityAlongPath) * dt, 0, 92);
  p.stalled = p.speed < 24 && !p.onGround;
  if (p.stalled) {
    p.pitch += (-0.34 - p.pitch) * dt * 1.6; // nose drops until speed returns
    if (state.elapsed > (state.stallWarnedAt || 0) + 2.5) {
      state.stallWarnedAt = state.elapsed;
      events.push("stall");
    }
  }
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 0.62));

  // --- heading from bank, position from heading/pitch/speed ---------------
  if (!p.onGround) {
    p.heading += Math.tan(p.roll) * (9.8 / Math.max(18, p.speed)) * dt * 1.55;
  } else {
    p.heading += input.bank * dt * 0.35 * clamp(p.speed / 20, 0, 1); // rudder taxi
    p.roll *= Math.max(0, 1 - dt * 4);
    p.pitch *= Math.max(0, 1 - dt * 4);
  }
  const vx = Math.sin(p.heading) * Math.cos(p.pitch) * p.speed + p.windX;
  const vz = -Math.cos(p.heading) * Math.cos(p.pitch) * p.speed + p.windZ;
  const vy = Math.sin(p.pitch) * p.speed - (p.stalled ? 6.5 : 0);
  p.sinkRate = -vy;
  p.x += vx * dt;
  p.z += vz * dt;
  p.y += vy * dt;
  p.propAngle += dt * (6 + p.throttle * 55) * (p.fuel > 0 ? 1 : 0.25);
  // Soft world edge: a kind headwind turns you back toward the coast.
  const edge = Math.hypot(p.x, p.z);
  if (edge > 5600) {
    p.x *= 5600 / edge;
    p.z *= 5600 / edge;
    say(state, "Open sea ahead — turn back to the Shattered Coast.");
  }

  // --- ground contact -------------------------------------------------------
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  const floorY = ground + 2.2;
  if (p.y <= floorY) {
    const sink = p.sinkRate;
    const aligned = Math.abs(Math.sin(p.heading)) < 0.42;
    if (!p.onGround) {
      if (onRunway(p.x, p.z, 6) && aligned && sink < 5.2 && Math.abs(p.roll) < 0.35) {
        p.onGround = true;
        p.y = RUNWAY.elevation + 2.2;
        state.touchdown = {
          sink, speed: p.speed,
          verdict: sink < 1.6 ? "greased it" : sink < 3.2 ? "firm and fair" : "heavy, but home",
        };
        events.push("touchdown");
        say(state, `Touchdown — ${state.touchdown.verdict}. Brake with B.`);
        if (sink > 3.2) damage(state, (sink - 3.2) * 7, events);
      } else if (ground <= 0.5) {
        crash(state, "Ditched in the sea. The mail is soggy, the pilot is fine.", events);
      } else if (sink > 4.2 || p.speed > 58 || Math.abs(p.roll) > 0.55) {
        crash(state, "Came down too hard on the hillside. She will fly again — after repairs.", events);
      } else {
        p.onGround = true;
        p.y = floorY;
        damage(state, 9, events);
        say(state, "Rough field landing! Take off again or press R to restart.");
        events.push("rough");
      }
    } else {
      p.y = onRunway(p.x, p.z, 6) ? RUNWAY.elevation + 2.2 : floorY;
    }
  } else if (p.y > floorY + 3) {
    p.onGround = false;
  }
  if (p.onGround) {
    const brake = input.brake ? 13 : 0;
    const rolling = onRunway(p.x, p.z, 6) ? 1.6 : 5.5;
    p.speed = Math.max(0, p.speed - (rolling + brake + (p.throttle < 0.2 ? 1.2 : 0)) * dt);
    if (p.throttle > 0.72 && p.speed > 30) p.onGround = false; // rotate
    if (p.onGround && p.speed < 2.5 && onRunway(p.x, p.z, 6)) {
      // The home strip crew refuels, repairs and reloads between legs.
      if (p.fuel < 99 || p.hull < 99) {
        p.fuel = Math.min(100, p.fuel + dt * 9);
        p.hull = Math.min(100, p.hull + dt * 7);
        if (state.elapsed > state.refuelNote + 4) {
          state.refuelNote = state.elapsed;
          say(state, "Ground crew: refuelling and patching the canvas…");
        }
      }
      if (mission.id === "landing" && !state.finished) finishSortie(state, events);
    }
  }

  stepObjectives(state, input, dt, events);
  stepParcels(state, dt, events);
}

function say(state, text) {
  state.message = text;
  state.messageUntil = state.elapsed + 5;
}

function damage(state, amount, events) {
  state.plane.hull -= amount;
  events.push("damage");
  if (state.plane.hull <= 0) {
    crash(state, "The Kestrel is too bent to fly. The post office sends a boat.", events);
  }
}

function crash(state, reason, events) {
  if (state.crashed || state.finished) return;
  state.crashed = true;
  state.crashReason = reason;
  state.plane.speed = 0;
  events.push("crash");
}

function finishSortie(state, events) {
  state.finished = true;
  const timeBonus = Math.max(0, Math.round((state.mission.parTime - state.elapsed) * 4));
  const careBonus = Math.round(state.plane.fuel * 2 + state.plane.hull * 2);
  state.score += 500 + timeBonus + careBonus;
  state.bonusNote = `Completion 500 · time bonus ${timeBonus} · care bonus ${careBonus}`;
  events.push("finish");
}

function stepObjectives(state, input, dt, events) {
  const p = state.plane;
  if (state.mission.id === "rings" && state.activeRing < RINGS.length) {
    const ring = RINGS[state.activeRing];
    const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (d < ring.radius) {
      const clean = d < ring.radius * 0.45;
      const points = (clean ? 160 : 100) * state.combo;
      state.score += points;
      state.goalsDone += 1;
      state.activeRing += 1;
      state.combo = Math.min(4, state.combo + (clean ? 1 : 0));
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      events.push(clean ? "ringClean" : "ring");
      say(state, clean
        ? `Dead centre! +${points} — combo x${state.combo}.`
        : `Through the ring. +${points}.`);
      if (state.activeRing >= RINGS.length) finishSortie(state, events);
    } else if (d > 900 && state.combo > 1 && state.elapsed > (state.comboResetAt || 0)) {
      // Wandering far off the route cools the combo back down.
      state.combo = 1;
      state.comboResetAt = state.elapsed + 20;
    }
  }
  if (state.mission.id === "parcels" && input.drop && p.cargo > 0 && !p.onGround) {
    if (state.elapsed > (state.lastDropAt || -9) + 1.2) {
      state.lastDropAt = state.elapsed;
      p.cargo -= 1;
      state.parcels.push({
        x: p.x, y: p.y - 3, z: p.z,
        vx: Math.sin(p.heading) * p.speed * 0.92 + p.windX,
        vy: Math.sin(p.pitch) * p.speed,
        vz: -Math.cos(p.heading) * p.speed * 0.92 + p.windZ,
        landed: false, hit: false,
      });
      events.push("drop");
      say(state, `Parcel away! ${p.cargo} left in the hold.`);
    }
  }
}

function stepParcels(state, dt, events) {
  for (const parcel of state.parcels) {
    if (parcel.landed) continue;
    parcel.vy -= 9.8 * dt;
    // A little drag, and the canopy opens: fall speed settles near 7 m/s.
    parcel.vx *= 1 - dt * 0.55;
    parcel.vz *= 1 - dt * 0.55;
    parcel.vy = Math.max(parcel.vy, -7.5);
    parcel.x += (parcel.vx + state.plane.windX * 0.7) * dt;
    parcel.z += (parcel.vz + state.plane.windZ * 0.7) * dt;
    parcel.y += parcel.vy * dt;
    const ground = Math.max(terrainHeight(parcel.x, parcel.z), 0);
    if (parcel.y <= ground + 1) {
      parcel.y = ground + 1;
      parcel.landed = true;
      let best = null;
      for (const pad of PADS) {
        const d = Math.hypot(parcel.x - pad.x, parcel.z - pad.z);
        if (!best || d < best.d) best = { pad, d };
      }
      if (best && best.d <= best.pad.radius && !state.padsHit.has(best.pad.id)) {
        parcel.hit = true;
        state.padsHit.add(best.pad.id);
        state.goalsDone += 1;
        const points = Math.round(220 - (best.d / best.pad.radius) * 90);
        state.score += points;
        events.push("parcelHit");
        say(state, `Delivered to ${best.pad.name}! +${points}.`);
        if (state.goalsDone >= PADS.length) finishSortie(state, events);
      } else {
        events.push("parcelMiss");
        say(state, best && best.d < 220
          ? `So close — ${Math.round(best.d)} m from ${best.pad.name}.`
          : "That one landed in the heather. The goats will read the postcards.");
        if (state.plane.cargo === 0 && state.parcels.every((q) => q.landed)
            && state.goalsDone < PADS.length) {
          say(state, "Hold is empty. Land on the home strip to reload parcels.");
          state.plane.cargo = 0;
          state.needsReload = true;
        }
      }
    }
  }
  // Reloading at the home strip restocks the hold for another run.
  if (state.needsReload && state.plane.onGround && state.plane.speed < 2.5
      && onRunway(state.plane.x, state.plane.z, 6)) {
    state.plane.cargo = PADS.length - state.goalsDone;
    state.needsReload = false;
    say(state, `Reloaded ${state.plane.cargo} parcel(s). Off you go.`);
  }
}

export function objectiveTarget(state) {
  // Where the HUD arrow points, and how far away it is.
  const p = state.plane;
  let target = null;
  let label = "";
  if (state.mission.id === "rings" && state.activeRing < RINGS.length) {
    target = RINGS[state.activeRing];
    label = `Ring ${state.activeRing + 1}/${RINGS.length}`;
  } else if (state.mission.id === "parcels") {
    const pad = PADS.find((q) => !state.padsHit.has(q.id));
    if (pad) { target = pad; label = pad.name; }
  }
  if (!target) {
    target = { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z };
    label = state.mission.id === "landing" ? "Runway 36" : "Home strip";
  }
  const dx = target.x - p.x;
  const dz = target.z - p.z;
  const bearing = Math.atan2(dx, -dz);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return {
    label,
    distance: Math.hypot(dx, dz),
    relativeBearing: rel,
    altitudeDelta: (target.y ?? 0) - p.y,
  };
}
