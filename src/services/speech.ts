/**
 * Reconhecimento de voz pelo navegador (Web Speech API).
 * Disponível no Chrome, Edge e Safari; o Firefox não oferece suporte.
 * A transcrição é enviada ao backend, que extrai os campos do lançamento.
 */

export const isSpeechSupported = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

export function startSpeechRecognition(
  onResult: (transcript: string) => void,
  onError: (message: string) => void,
  lang: 'pt' | 'en' = 'pt'
): { stop: () => void } | null {
  const isPt = lang === 'pt';
  const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (!SpeechRec) {
    onError(
      isPt
        ? 'Seu navegador não suporta entrada por voz. Use o Chrome/Edge ou a aba Chat.'
        : 'Your browser does not support voice input. Use Chrome/Edge or the Chat tab.'
    );
    return null;
  }

  try {
    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = isPt ? 'pt-BR' : 'en-US';

    recognition.onresult = (event: any) => {
      onResult(event.results?.[0]?.[0]?.transcript || '');
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        onError(
          isPt
            ? 'Permissão de microfone negada. Libere o microfone no navegador ou use a aba Chat.'
            : 'Microphone permission denied. Allow it in the browser or use the Chat tab.'
        );
      } else if (event.error === 'no-speech') {
        onError(isPt ? 'Nenhuma fala detectada. Tente novamente.' : 'No speech detected. Try again.');
      } else {
        onError(isPt ? `Erro no áudio: ${event.error}` : `Audio error: ${event.error}`);
      }
    };

    recognition.start();
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          /* já parado */
        }
      },
    };
  } catch {
    onError(isPt ? 'Não foi possível iniciar o microfone.' : 'Could not start the microphone.');
    return null;
  }
}
