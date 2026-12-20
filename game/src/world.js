// The Shattered Coast: a hand-placed archipelago. Terrain height is a pure
// function of (x, z) so physics, rendering and the minimap always agree.
// Coordinates are metres; x is east, z is south, y is altitude above the sea.

export const RUNWAY = {
  // A grass-and-gravel strip on Home Island, heading north (18/36).
  x: 0, z: 0, length: 620, width: 46, heading: 0, elevation: 14,
};

const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 120, name: "Home Island" },
  { x: -2600, z: -1900, r: 1300, h: 300, name: "Kestrel Peak" },
  { x: 2500, z: -2300, r: 1150, h: 210, name: "Saltmarsh Isle" },
  { x: 3100, z: 900, r: 1000, h: 160, name: "Gull Rock" },
  { x: -3000, z: 1500, r: 1250, h: 240, name: "Pinefall Isle" },
  { x: 400, z: -4200, r: 1400, h: 340, name: "The Crown" },
  { x: -800, z: 3800, r: 1100, h: 150, name: "Low Lantern Cay" },
  { x: 4200, z: -600, r: 800, h: 130, name: "East Spit" },
  { x: -4400, z: -400, r: 900, h: 190, name: "West Watch" },
];

function ridgeNoise(x, z) {
  // Layered sines: cheap, deterministic relief with no stored heightmap.
  return (
    Math.sin(x * 0.0016 + z * 0.0009) * 0.45 +
    Math.sin(x * 0.0042 - z * 0.0031) * 0.3 +
    Math.sin((x + z) * 0.009) * 0.16 +
    Math.sin(x * 0.021) * Math.cos(z * 0.017) * 0.09
  );
}

export function terrainHeight(x, z) {
  let best = -26; // seabed
  for (const isle of ISLANDS) {
    const dx = x - isle.x;
    const dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 > 2.6) continue;
    const dome = Math.exp(-d2 * 1.55);
    const relief = 1 + ridgeNoise(x, z) * 0.55 * Math.min(1, dome * 1.6);
    const h = -24 + (isle.h + 24) * dome * relief;
    if (h > best) best = h;
  }
  // Flatten the airfield plateau around the runway so landings are fair.
  const ax = Math.abs(x - RUNWAY.x);
  const az = Math.abs(z - RUNWAY.z);
  const flat = smoothstep(430, 190, Math.max(ax * 1.15, az));
  if (flat > 0) best = best * (1 - flat) + RUNWAY.elevation * flat;
  return best;
}

function smoothstep(edge0, edge1, v) {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function onRunway(x, z, margin = 0) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + margin &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2 + margin
  );
}

// Golden courier rings for the Dawn Ring Run, threaded between the islands.
export const RINGS = [
  { x: 0, y: 150, z: -950 },
  { x: -700, y: 210, z: -1650 },
  { x: -1650, y: 300, z: -2050 },
  { x: -900, y: 380, z: -3000 },
  { x: 350, y: 330, z: -3400 },
  { x: 1500, y: 250, z: -2800 },
  { x: 2050, y: 190, z: -1700 },
  { x: 900, y: 160, z: -800 },
].map((r, i) => ({ ...r, id: i, radius: 42 }));

// Parcel pads: painted circles on village greens and harbour quays.
export const PADS = [
  { x: 520, z: -420, name: "Home Village green" },
  { x: -2350, z: -1650, name: "Kestrel Peak hamlet" },
  { x: 2350, z: -2050, name: "Saltmarsh quay" },
  { x: -2750, z: 1250, name: "Pinefall clearing" },
].map((p, i) => ({ ...p, id: i, radius: 55, y: 0 }));
for (const pad of PADS) pad.y = Math.max(2, terrainHeight(pad.x, pad.z));

// Scenery placed once with a seeded scatter so every visit looks the same.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildScenery() {
  const rand = seeded(20261220);
  const trees = [];
  const houses = [];
  const clouds = [];
  const ships = [];
  for (let i = 0; i < 2600 && trees.length < 900; i++) {
    const x = (rand() - 0.5) * 9800;
    const z = (rand() - 0.5) * 9800;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 190 || onRunway(x, z, 90)) continue;
    trees.push({ x, z, y: h, size: 13 + rand() * 17, tone: rand() });
  }
  const villages = [
    { x: 520, z: -420, n: 16 }, { x: -2350, z: -1650, n: 10 },
    { x: 2350, z: -2050, n: 12 }, { x: -2750, z: 1250, n: 9 },
    { x: 300, z: 520, n: 8 }, { x: 2950, z: 750, n: 7 },
  ];
  for (const v of villages) {
    for (let i = 0; i < v.n; i++) {
      const x = v.x + (rand() - 0.5) * 460;
      const z = v.z + (rand() - 0.5) * 460;
      const h = terrainHeight(x, z);
      if (h < 3 || onRunway(x, z, 80)) continue;
      houses.push({ x, z, y: h, w: 26 + rand() * 22, tone: rand() });
    }
  }
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rand() - 0.5) * 11000,
      z: (rand() - 0.5) * 11000,
      y: 520 + rand() * 320,
      size: 260 + rand() * 420,
      drift: 2 + rand() * 4,
    });
  }
  for (let i = 0; i < 7; i++) {
    ships.push({
      x: (rand() - 0.5) * 8000,
      z: (rand() - 0.5) * 8000,
      heading: rand() * Math.PI * 2,
      speed: 3 + rand() * 4,
    });
  }
  return {
    trees, houses, clouds, ships,
    lighthouse: { x: 1180, z: -1180, y: Math.max(4, terrainHeight(1180, -1180)) },
    islands: ISLANDS,
  };
}
