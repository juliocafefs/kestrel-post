// Three sorties for the Kestrel Post, each asking for a different discipline:
// threading rings, dropping parcels, and landing in a dusk crosswind.
import { RINGS, PADS } from "./world.js";

export const MISSIONS = [
  {
    id: "rings",
    title: "1 · Dawn Ring Run",
    brief: "Thread all 8 golden courier rings before the fuel runs dry.",
    detail: "Rings glow in order. Land on the home strip to refuel and repair.",
    sky: "dawn",
    start: { x: 0, y: 120, z: 250, heading: 0, speed: 46, throttle: 0.62 },
    fuel: 100,
    parTime: 210,
    goals: RINGS.length,
    goalLabel: "rings",
  },
  {
    id: "parcels",
    title: "2 · Parcel Post",
    brief: "Drop 4 mail parcels onto the painted pads (Space to release).",
    detail: "Parcels keep your speed and drift with the wind. Aim short, fly slow.",
    sky: "noon",
    start: { x: 0, y: 210, z: 650, heading: 0, speed: 48, throttle: 0.6 },
    fuel: 100,
    parTime: 330,
    goals: PADS.length,
    goalLabel: "parcels delivered",
  },
  {
    id: "landing",
    title: "3 · Dusk Storm Landing",
    brief: "Bring her home: land on runway 36 in a gusting crosswind and stop.",
    detail: "Approach from the south, mind the sink rate, brake with B on rollout.",
    sky: "dusk",
    start: { x: 260, y: 330, z: 2600, heading: 0, speed: 52, throttle: 0.55 },
    fuel: 46,
    parTime: 180,
    goals: 1,
    goalLabel: "safe landing",
    wind: { from: 0.9, strength: 11, gust: 7 },
  },
];

export function gradeSortie(state) {
  // Stars reward finishing, then fuel and hull kept, then beating par time.
  if (!state.finished) return 0;
  let stars = 1;
  if (state.plane.fuel > 18 && state.plane.hull > 55) stars = 2;
  if (stars === 2 && state.elapsed <= state.mission.parTime) stars = 3;
  return stars;
}

export function debriefLines(state) {
  const p = state.plane;
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60).toString().padStart(2, "0");
  const lines = [
    `Sortie time  ${mins}:${secs}   (par ${Math.floor(state.mission.parTime / 60)}:${(state.mission.parTime % 60).toString().padStart(2, "0")})`,
    `Score  ${state.score}        Best combo  x${state.bestCombo}`,
    `Fuel remaining  ${Math.max(0, Math.round(p.fuel))}%      Hull  ${Math.max(0, Math.round(p.hull))}%`,
  ];
  if (state.touchdown) {
    lines.push(
      `Touchdown  ${state.touchdown.sink.toFixed(1)} m/s sink at ${Math.round(state.touchdown.speed * 1.94)} kt — ${state.touchdown.verdict}`,
    );
  }
  if (state.crashReason) lines.push(state.crashReason);
  return lines;
}
