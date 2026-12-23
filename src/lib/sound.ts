let audio: AudioContext | null = null;

/** Browsers only let sound play after a tap, so call this from the tap that starts a timer. */
export function unlockSound(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") void audio.resume();
  } catch {
    audio = null;
  }
}

/** `done` ends a rest, `tick` counts down to a change of speed and `go` marks it. */
const BEEPS = {
  done: { frequency: 880, length: 0.18, offsets: [0, 0.25, 0.5] },
  tick: { frequency: 660, length: 0.1, offsets: [0] },
  go: { frequency: 1040, length: 0.45, offsets: [0] },
} as const;

export function beep(kind: keyof typeof BEEPS): void {
  if (!audio || audio.state !== "running") return;
  const { frequency, length, offsets } = BEEPS[kind];
  for (const offset of offsets) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const at = audio.currentTime + offset;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.4, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + length + 0.02);
  }
}

/** Reads a sentence out loud, if the device has a Vietnamese voice. */
export function speak(text: string): void {
  if (!("speechSynthesis" in window)) return;
  const voice = speechSynthesis.getVoices().find(({ lang }) => lang.toLowerCase().startsWith("vi"));
  if (!voice) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}
