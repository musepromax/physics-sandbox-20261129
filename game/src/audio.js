// Gravity Forge's sounds: synthesized with WebAudio, no audio files.
// Everything is guarded, so a browser without audio (or a muted tab) just
// plays silent. Sounds only start after a user gesture.
export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context) return context;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
      const length = context.sampleRate * 0.5;
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  function noise(duration, volume, filterFreq) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !noiseBuffer) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start();
      src.stop(ctx.currentTime + duration);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    click() {
      tone(660, 0.06, 'sine', 0.12);
    },
    place() {
      tone(440, 0.08, 'triangle', 0.16, 330);
    },
    thud(strength) {
      noise(0.12, Math.min(0.3, 0.05 + strength * 0.001), 300);
    },
    pop() {
      tone(520, 0.12, 'sine', 0.2, 120);
      noise(0.08, 0.12, 1200);
    },
    boom() {
      noise(0.7, 0.5, 500);
      tone(90, 0.5, 'sine', 0.35, 40);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => {
        window.setTimeout(() => tone(f, 0.22, 'triangle', 0.18), i * 110);
      });
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
