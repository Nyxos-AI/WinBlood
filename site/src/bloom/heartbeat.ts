// The heartbeat of the bloom, as sound: two low thumps.
/** Seconds between two heartbeats. */
export const BEAT = 1.5;

let audio: AudioContext | undefined;

export function thump() {
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume();
  for (const [delay, pitch, volume] of [
    [0.02, 64, 0.9],
    [0.3, 52, 0.63],
  ]) {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const t = audio.currentTime + delay;
    tone.frequency.setValueAtTime(pitch, t);
    tone.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    tone.connect(gain).connect(audio.destination);
    tone.start(t);
    tone.stop(t + 0.26);
  }
}

/** How loud the heart is at a moment, for waveforms. */
export function loudness(t: number) {
  const p = t % BEAT;
  return (
    Math.exp(-(((p - 0.09) / 0.06) ** 2)) +
    0.62 * Math.exp(-(((p - 0.38) / 0.07) ** 2))
  );
}
