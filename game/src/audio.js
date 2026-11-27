// Gobble Dash — procedural sound, no audio files.
// Every effect is a few oscillators shaped in code (gobble,
// knife clang, footsteps, pickup chime), and the music is a
// small autumn loop of bass and plucked notes. Nothing is
// created until the player first interacts, so the page stays
// silent on the title screen and in screenshot mode.

export function createSoundBank() {
  let audio = null;
  let musicTimer = null;
  let muted = false;
  // A short folk-ish loop in A minor, one bar of bass plus a
  // wandering melody note per beat.
  const melody = [440, 523, 440, 392, 330, 392, 440, 523, 659, 523, 440, 392];
  const bass = [110, 110, 130, 98];
  let beat = 0;

  function ensureAudio() {
    if (audio) return audio;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audio = new AudioContext();
    } catch {
      audio = null;
    }
    return audio;
  }

  function tone(frequency, duration, type, volume, slideTo) {
    const ctx = ensureAudio();
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume || 0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Sound is garnish: a failed note never stops the game.
    }
  }

  function noiseBurst(duration, volume) {
    const ctx = ensureAudio();
    if (!ctx || muted) return;
    try {
      const length = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume || 0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();
    } catch {
      // Sound is garnish.
    }
  }

  return {
    /** Call on the first click or key press; resumes a suspended context. */
    unlock() {
      const ctx = ensureAudio();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** The turkey's own two-note gobble. */
    gobble() {
      tone(320, 0.09, 'square', 0.08, 180);
      setTimeout(() => tone(420, 0.12, 'square', 0.09, 240), 90);
    },
    jump() {
      tone(280, 0.16, 'sine', 0.1, 560);
    },
    dash() {
      noiseBurst(0.25, 0.12);
      tone(180, 0.22, 'sawtooth', 0.06, 520);
    },
    step() {
      noiseBurst(0.05, 0.04);
    },
    knifeClang() {
      tone(1240, 0.28, 'triangle', 0.14, 880);
      tone(1860, 0.18, 'sine', 0.07, 1200);
      noiseBurst(0.08, 0.1);
    },
    ovenWhoosh() {
      noiseBurst(0.3, 0.1);
      tone(90, 0.3, 'sawtooth', 0.07, 60);
    },
    cornPickup() {
      tone(880, 0.08, 'sine', 0.1);
      setTimeout(() => tone(1320, 0.12, 'sine', 0.1), 70);
    },
    gravySlurp() {
      tone(300, 0.2, 'sine', 0.1, 620);
      setTimeout(() => tone(520, 0.16, 'sine', 0.09, 780), 120);
    },
    shieldBreak() {
      tone(700, 0.2, 'triangle', 0.12, 200);
      noiseBurst(0.15, 0.12);
    },
    hit() {
      tone(160, 0.25, 'sawtooth', 0.14, 70);
      noiseBurst(0.12, 0.12);
    },
    caught() {
      [392, 330, 262, 196].forEach((note, i) => {
        setTimeout(() => tone(note, 0.4, 'triangle', 0.12), i * 220);
      });
    },
    escaped() {
      [330, 392, 440, 523, 659, 784].forEach((note, i) => {
        setTimeout(() => tone(note, 0.3, 'triangle', 0.11), i * 130);
      });
    },
    startMusic() {
      if (musicTimer || !ensureAudio()) return;
      musicTimer = setInterval(() => {
        if (muted) return;
        const note = melody[beat % melody.length];
        const low = bass[Math.floor(beat / 3) % bass.length];
        tone(low, 0.5, 'triangle', 0.07);
        if (beat % 2 === 0) tone(note, 0.3, 'sine', 0.05);
        beat += 1;
      }, 300);
    },
    stopMusic() {
      if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
