import { prefs } from '../store';

type AudioCtor = new () => AudioContext;

let context: AudioContext | null = null;

/**
 * Som curto de navegação (preferência "Som de navegação"). Criado sob demanda e
 * silencioso em aparelhos sem Web Audio; uma falha nunca interfere no controle.
 */
export function playUiSound(kind: 'move' | 'ok' = 'move'): void {
  try {
    if (!prefs.value.sounds || typeof window === 'undefined') return;
    const win = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    const AudioCtor = win.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtor) return;
    if (!context) context = new AudioCtor();
    if (context.state === 'suspended') void context.resume();
    const now = context.currentTime;
    const duration = kind === 'ok' ? 0.09 : 0.045;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = kind === 'ok' ? 880 : 540;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.035, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  } catch {
    /* aparelho sem áudio ou bloqueado: ignora */
  }
}
