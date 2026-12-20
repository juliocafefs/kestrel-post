// All sound is synthesised: a puttering engine, wind, and post-office chimes.
// Nothing starts until the first key or click, as browsers require.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // Wind: filtered noise whose gain follows airspeed.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(band).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, when, dur, type = "sine", vol = 0.16) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (muted && engineGain) engineGain.gain.value = 0;
      if (muted && windGain) windGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    update(plane, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const rpm = flying ? 42 + plane.throttle * 68 + plane.speed * 0.25 : 0;
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.05 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(
        flying ? Math.min(0.09, plane.speed * 0.0011) : 0, t, 0.15,
      );
    },
    event(name) {
      if (!ensure() || muted) return;
      if (name === "ring") { tone(880, 0, 0.18); tone(1318, 0.09, 0.24); }
      else if (name === "ringClean") { tone(880, 0, 0.16); tone(1174, 0.08, 0.16); tone(1568, 0.16, 0.3); }
      else if (name === "drop") tone(392, 0, 0.2, "triangle", 0.12);
      else if (name === "parcelHit") { tone(659, 0, 0.16); tone(988, 0.1, 0.28); }
      else if (name === "parcelMiss") tone(220, 0, 0.3, "triangle", 0.1);
      else if (name === "touchdown") tone(196, 0, 0.22, "triangle", 0.14);
      else if (name === "rough" || name === "damage") tone(110, 0, 0.3, "square", 0.07);
      else if (name === "stall") { tone(740, 0, 0.12, "square", 0.05); tone(740, 0.16, 0.12, "square", 0.05); }
      else if (name === "crash") { tone(82, 0, 0.7, "sawtooth", 0.14); tone(55, 0.1, 0.8, "triangle", 0.16); }
      else if (name === "finish") {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.34));
      }
    },
  };
}
