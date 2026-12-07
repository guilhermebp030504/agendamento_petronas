/** Alertas sonoros sintetizados com Web Audio API (sem arquivos de áudio). */
let ctx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  return ctx;
}

/** Deve ser chamado a partir de um gesto do usuário (política de autoplay dos navegadores). */
export async function unlockAudio(): Promise<boolean> {
  const c = getAudioContext();
  if (!c) return false;
  if (c.state === "suspended") await c.resume();
  return c.state === "running";
}

export function audioReady() {
  return ctx?.state === "running";
}

const PATTERNS = {
  /** Novo agendamento: arpejo ascendente, bem perceptível */
  new: [[660, 0, 0.16], [880, 0.17, 0.16], [1320, 0.34, 0.32]],
  /** Atendimento próximo: dois bipes repetidos */
  soon: [[988, 0, 0.14], [988, 0.2, 0.14], [740, 0.55, 0.14], [740, 0.75, 0.14]],
  /** Aviso discreto (cancelamento, alteração) */
  info: [[520, 0, 0.12], [390, 0.14, 0.18]],
} as const;

export function playAlert(kind: keyof typeof PATTERNS) {
  const c = getAudioContext();
  if (!c || c.state !== "running") return;
  const t0 = c.currentTime + 0.02;
  for (const [freq, start, dur] of PATTERNS[kind]) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0 + start);
    gain.gain.exponentialRampToValueAtTime(0.35, t0 + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0 + start);
    osc.stop(t0 + start + dur + 0.05);
  }
}
