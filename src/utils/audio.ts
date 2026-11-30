/**
 * Gravação de voz no próprio app.
 *
 * Por que não usar só a Web Speech API: no Chrome ela envia o áudio ao serviço de
 * reconhecimento do Google e falha com o erro "network" no Brave, Opera, Edge, em
 * redes corporativas/VPN e quando esse serviço está fora. Aqui o áudio é gravado
 * com MediaRecorder (Chrome, Edge, Firefox, Safari), convertido em WAV mono 16 kHz
 * e enviado ao nosso backend, que transcreve e extrai o lançamento com a IA.
 */

export const MAX_RECORDING_SECONDS = 30;
const TARGET_RATE = 16_000;

export class RecorderError extends Error {
  constructor(public code: 'unsupported' | 'denied' | 'no-device' | 'busy' | 'insecure' | 'empty' | 'unknown', message: string) {
    super(message);
  }
}

export const isRecordingSupported = (): boolean =>
  typeof window !== 'undefined' &&
  typeof MediaRecorder !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia);

export interface Recording {
  /** Encerra a gravação e devolve o WAV em base64 (sem prefixo "data:"). */
  stop: () => Promise<{ base64: string; seconds: number }>;
  /** Descarta a gravação e libera o microfone. */
  cancel: () => void;
}

const messages = (isPt: boolean) => ({
  unsupported: isPt
    ? 'Este navegador não permite gravar áudio. Escreva sua mensagem.'
    : 'This browser cannot record audio. Type your message instead.',
  insecure: isPt
    ? 'O microfone só funciona em conexão segura (https).'
    : 'The microphone only works over a secure connection (https).',
  denied: isPt
    ? 'O navegador bloqueou o microfone. Clique no cadeado ao lado do endereço do site, permita o microfone e tente de novo.'
    : 'The browser blocked the microphone. Click the lock next to the site address, allow the microphone and try again.',
  'no-device': isPt ? 'Nenhum microfone encontrado neste aparelho.' : 'No microphone found on this device.',
  busy: isPt
    ? 'O microfone está sendo usado por outro app (ex.: chamada de vídeo). Feche-o e tente de novo.'
    : 'Another app is using the microphone (e.g. a video call). Close it and try again.',
  empty: isPt ? 'Não captei áudio. Segure um pouco mais e fale perto do microfone.' : 'No audio captured. Hold a bit longer and speak closer.',
  unknown: isPt ? 'Não foi possível usar o microfone.' : 'Could not use the microphone.',
});

/**
 * Pede o microfone e começa a gravar. `onLevel` recebe o volume (0–1) ~20x/s,
 * para animar a interface; `onAutoStop` é chamado ao atingir o tempo máximo.
 */
export async function startRecording(
  isPt: boolean,
  onLevel?: (level: number) => void,
  onAutoStop?: () => void,
): Promise<Recording> {
  const msg = messages(isPt);
  if (!window.isSecureContext) throw new RecorderError('insecure', msg.insecure);
  if (!isRecordingSupported()) throw new RecorderError('unsupported', msg.unsupported);

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (err) {
    const name = (err as DOMException)?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new RecorderError('denied', msg.denied);
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new RecorderError('no-device', msg['no-device']);
    if (name === 'NotReadableError' || name === 'AbortError') throw new RecorderError('busy', msg.busy);
    throw new RecorderError('unknown', msg.unknown);
  }

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  // Medidor de volume para a animação
  let meterCtx: AudioContext | null = null;
  let meterTimer: number | undefined;
  if (onLevel) {
    try {
      meterCtx = new AudioContext();
      const analyser = meterCtx.createAnalyser();
      analyser.fftSize = 256;
      meterCtx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      meterTimer = window.setInterval(() => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        onLevel(Math.min(1, peak / 64));
      }, 50);
    } catch {
      /* sem medidor: só a animação padrão */
    }
  }

  const startedAt = performance.now();
  const autoStop = window.setTimeout(() => onAutoStop?.(), MAX_RECORDING_SECONDS * 1000);

  const release = () => {
    window.clearTimeout(autoStop);
    window.clearInterval(meterTimer);
    meterCtx?.close().catch(() => undefined);
    stream.getTracks().forEach((t) => t.stop());
  };

  recorder.start(250);

  return {
    cancel: () => {
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
    stop: () =>
      new Promise((resolve, reject) => {
        recorder.onstop = async () => {
          release();
          const seconds = (performance.now() - startedAt) / 1000;
          try {
            const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
            if (blob.size < 500 || seconds < 0.6) throw new RecorderError('empty', msg.empty);
            resolve({ base64: await toWavBase64(blob), seconds });
          } catch (err) {
            reject(err instanceof RecorderError ? err : new RecorderError('unknown', msg.unknown));
          }
        };
        if (recorder.state === 'inactive') recorder.onstop?.(new Event('stop'));
        else recorder.stop();
      }),
  };
}

/** Decodifica o áudio do MediaRecorder (webm/ogg/mp4), reamostra para 16 kHz mono e gera um WAV PCM 16 bits. */
async function toWavBase64(blob: Blob): Promise<string> {
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    ctx.close().catch(() => undefined);
  }
  const length = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE));
  const offline = new OfflineAudioContext(1, length, TARGET_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);

  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_RATE, true);
  view.setUint32(28, TARGET_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
