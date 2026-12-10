/** Small synthesized sounds, so there is nothing to download. */
const KEY = 'playa:muted';
let context: AudioContext | null = null;
let muted = localStorage.getItem(KEY) === '1';

/** Browsers only allow audio after a tap, so this runs when the player walks in. */
export function unlock(): void {
  context ??= new AudioContext();
  void context.resume();
}

export const isMuted = (): boolean => muted;

export function setMuted(value: boolean): void {
  muted = value;
  localStorage.setItem(KEY, value ? '1' : '0');
}

function note(frequency: number, at: number, length: number, volume = 0.05, type: OscillatorType = 'square'): void {
  if (!context) return;
  const start = context.currentTime + at;
  const tone = context.createOscillator();
  const gain = context.createGain();
  tone.type = type;
  tone.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  tone.connect(gain).connect(context.destination);
  tone.start(start);
  tone.stop(start + length);
}

function wash(length: number, volume: number): void {
  if (!context) return;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
}

const SOUNDS = {
  tuna: () => {
    wash(0.5, 0.18);
    note(520, 0, 0.12);
    note(780, 0.1, 0.16);
  },
  catch: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.08, 0.2)),
  kick: () => {
    note(170, 0, 0.12, 0.14, 'triangle');
    note(340, 0.03, 0.08, 0.05, 'triangle');
  },
  chat: () => note(880, 0, 0.06, 0.025, 'triangle'),
  wave: () => wash(1.6, 0.3),
  buy: () => [784, 988, 1319].forEach((f, i) => note(f, i * 0.07, 0.25, 0.05, 'triangle')),
  /** Fourteen seconds of dance music at 120 beats per minute. */
  party: () => {
    const roots = [131, 175, 196, 175];
    const melody = [523, 0, 659, 784, 0, 784, 880, 784, 698, 0, 880, 1047, 0, 880, 784, 659];
    for (let beat = 0; beat < 27; beat++) {
      const at = beat * 0.5;
      const root = roots[Math.floor(beat / 4) % roots.length]!;
      note(62, at, 0.16, 0.22, 'sine');
      note(root, at + 0.25, 0.18, 0.09, 'triangle');
      note(root * 1.5, at + 0.375, 0.1, 0.05, 'triangle');
      note(6200, at + 0.25, 0.04, 0.012);
      for (const half of [0, 1]) {
        const pitch = melody[(beat * 2 + half) % melody.length]!;
        if (pitch) note(pitch, at + half * 0.25, 0.2, 0.035);
      }
    }
  },
};

export function play(name: keyof typeof SOUNDS): void {
  if (muted || !context || document.hidden) return;
  SOUNDS[name]();
}
