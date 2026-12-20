# kestrel-post

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/juliocafefs/kestrel-post/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/juliocafefs/kestrel-post/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Kestrel Post** is a flight game about the little red mail plane that serves
the Shattered Coast: eight hand-placed islands, one grass-and-gravel strip,
a lighthouse, villages with lit windows, and three sorties that each ask for
a different kind of flying.

- **Dawn Ring Run** — thread 8 golden courier rings in order, combo for
  dead-centre passes, land to refuel and repair between legs
- **Parcel Post** — drop 4 mail parcels onto painted pads; they keep your
  speed, drift with the wind and open little canopies, so aim short
- **Dusk Storm Landing** — a gusting crosswind, a short strip, runway edge
  lights and a touchdown verdict that remembers your sink rate
- Honest arcade flight: throttle, pitch and bank trade against each other,
  stalls drop the nose, fuel and hull turn every sortie into decisions
- Chase and cockpit cameras, a dashboard of lit brass-rimmed gauges
  (altitude, speed, heading, attitude, fuel), compass strip, speed and
  altitude tapes, minimap, objective arrow and synthesised engine/wind audio
- Hand-rolled 3D on a 2D canvas: projected terrain tiles, billboard pines,
  houses, ships and clouds. No assets, no network, no build step

## Controls

W/S throttle · arrow keys or A/D bank and climb · hold mouse to steer ·
Space drop parcel · B brake · C cockpit/chase · P pause · H help · M mute ·
1–3 choose a sortie · Enter take off · R restart

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## License

MIT — see LICENSE.
