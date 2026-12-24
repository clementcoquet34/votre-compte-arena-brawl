export class AudioManager {
  constructor() {
    this.enabled = true;
    this.context = null;
    this.musicTimer = null;
    this.step = 0;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return null;
      this.context = new Context();
    }
    if (this.context.state === 'suspended') this.context.resume();
    return this.context;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.stopMusic();
  }

  tone(frequency, duration = 0.12, type = 'sine', volume = 0.06, delay = 0) {
    const context = this.ensure();
    if (!context) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  noise(duration = 0.18, volume = 0.08) {
    const context = this.ensure();
    if (!context) return;
    const length = Math.floor(context.sampleRate * duration);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(gain).connect(context.destination);
    source.start();
  }

  ui() {
    this.tone(520, 0.07, 'square', 0.035);
  }

  attack() {
    this.tone(240, 0.09, 'sawtooth', 0.045);
    this.tone(520, 0.08, 'square', 0.025, 0.03);
  }

  hit() {
    this.tone(110, 0.1, 'square', 0.05);
    this.noise(0.08, 0.035);
  }

  explosion() {
    this.tone(75, 0.28, 'sawtooth', 0.07);
    this.noise(0.28, 0.09);
  }

  reward() {
    [523, 659, 784].forEach((note, index) => this.tone(note, 0.18, 'triangle', 0.05, index * 0.1));
  }

  startMusic() {
    if (!this.enabled || this.musicTimer) return;
    this.ensure();
    const notes = [130.81, 164.81, 196, 164.81, 146.83, 174.61, 220, 174.61];
    this.musicTimer = setInterval(() => {
      if (!this.enabled) return;
      this.tone(notes[this.step % notes.length], 0.22, 'triangle', 0.018);
      if (this.step % 2 === 0) this.tone(notes[this.step % notes.length] * 2, 0.1, 'sine', 0.012, 0.12);
      this.step += 1;
    }, 320);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
