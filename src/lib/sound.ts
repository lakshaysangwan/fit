/** Part of Safari's Audio Session API, which TypeScript does not know yet. */
type WithAudioSession = Navigator & { audioSession?: { type: string } };

/** Two soft notes going up: clear in a noisy room, and nothing like an alarm. */
const NOTES_HZ = [660, 880];
const NOTE_S = 0.28;
const PEAK_VOLUME = 0.25;
const FADE_IN_S = 0.02;
/** Exponential fades cannot reach zero, so they end at a level nobody hears. */
const SILENCE = 0.0001;

let context: AudioContext | undefined;

/**
 * Browsers allow sound only after a tap, so this runs on the tap that starts the rest. The sound system sleeps again
 * right away: an open one can take the speakers from music that is playing.
 */
export function unlockSound(): void {
  try {
    const { audioSession } = navigator as WithAudioSession;
    // "ambient" plays along with music from another app, and stays silent when the phone is on silent.
    if (audioSession) audioSession.type = "ambient";
    const unlocked = (context ??= new AudioContext());
    void unlocked.resume().then(() => unlocked.suspend());
  } catch {
    // No sound on this device. The countdown still changes colour.
  }
}

function playNote(audio: AudioContext, frequency: number, at: number): OscillatorNode {
  const volume = audio.createGain();
  volume.gain.setValueAtTime(SILENCE, at);
  volume.gain.exponentialRampToValueAtTime(PEAK_VOLUME, at + FADE_IN_S);
  volume.gain.exponentialRampToValueAtTime(SILENCE, at + NOTE_S);
  volume.connect(audio.destination);
  const note = audio.createOscillator();
  note.frequency.value = frequency;
  note.connect(volume);
  note.start(at);
  note.stop(at + NOTE_S);
  return note;
}

/** A short chime. Silent when no tap has unlocked sound yet. */
export async function chime(): Promise<void> {
  const audio = context;
  if (!audio) return;
  await audio.resume();
  const notes = NOTES_HZ.map((frequency, i) => playNote(audio, frequency, audio.currentTime + i * NOTE_S));
  notes.at(-1)!.onended = () => void audio.suspend();
}
