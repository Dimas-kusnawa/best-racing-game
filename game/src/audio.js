// audio.js — all sound is synthesised with WebAudio: no audio files.
// Engine hum (two detuned oscillators pitched by speed), tyre screech
// (looped noise through a band-pass), countdown beeps and a finish fanfare.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.skidSrc = null;
    this.lastTick = -1;
    this.muted = false;
  }

  // Browsers need a user gesture first; call from any keydown / click.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);

      // Engine: saw + square an octave apart, low-passed.
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 60;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 30;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.4;
      this.engineOsc1.connect(filter);
      this.engineOsc2.connect(g2);
      g2.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc1.start();
      this.engineOsc2.start();

      // Skid: white noise loop through a high band-pass.
      const len = this.ctx.sampleRate * 1;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.skidSrc = this.ctx.createBufferSource();
      this.skidSrc.buffer = buf;
      this.skidSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 1.4;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSrc.connect(bp);
      bp.connect(this.skidGain);
      this.skidGain.connect(this.master);
      this.skidSrc.start();
    } catch {
      this.ctx = null; // no audio, game still plays
    }
  }

  engine(player) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const speedN = Math.min(1, Math.abs(player.speed) / 430);
    const rpm = 55 + speedN * 165 + (player.boosting ? 30 : 0);
    this.engineOsc1.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 0.5, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.05 + speedN * 0.075, t, 0.1);
    const skid = player.drifting || (player.skid > 0.25 && Math.abs(player.speed) > 120) ? player.skid : 0;
    this.skidGain.gain.setTargetAtTime(skid * 0.16, t, 0.05);
  }

  beep(freq, dur, when = 0, type = 'sine', vol = 0.22) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // Called every frame during the countdown; beeps once per number.
  countdownTick(n, countdown) {
    if (!this.ctx) return;
    const shown = Math.ceil(countdown - 0.9);
    if (shown !== this.lastTick && shown >= 1 && shown <= 3) {
      this.lastTick = shown;
      this.beep(440, 0.14, 0, 'square', 0.14);
    }
  }

  go() {
    this.beep(880, 0.5, 0, 'square', 0.2);
    this.beep(1320, 0.3, 0.02, 'sine', 0.12);
  }

  lap() {
    this.beep(660, 0.12, 0, 'sine', 0.18);
    this.beep(990, 0.18, 0.1, 'sine', 0.18);
  }

  fanfare(position) {
    if (!this.ctx) return;
    const notes = position === 1 ? [523, 659, 784, 1047] : [392, 494, 587];
    notes.forEach((f, i) => this.beep(f, 0.28, i * 0.14, 'triangle', 0.2));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
