import { AiInsight, FinancialSummary, Transaction, TransactionType } from '../types/financial.ts';

export interface ParsedExpenseResponse {
  title: string;
  date: string;
  description: string;
  amount: number;
  category: string;
  type: TransactionType;
}

export class AiService {
  static async parseExpenseText(text: string): Promise<ParsedExpenseResponse> {
    const res = await fetch('/api/ai/parse-expense', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    if (!res.ok) {
      throw new Error('Falha ao processar texto com inteligência artificial');
    }

    const json = await res.json();
    return json.data;
  }

  static async getSavingsInsights(
    summary: FinancialSummary,
    transactions: Transaction[],
    language: 'pt' | 'en' = 'pt'
  ): Promise<AiInsight[]> {
    const res = await fetch('/api/ai/insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary, transactions, language }),
    });

    if (!res.ok) {
      throw new Error('Falha ao gerar insights');
    }

    const json = await res.json();
    return json.insights || [];
  }

  // Assistente de Voz usando Web Speech API nativa com suporte ao português brasileiro
  static startSpeechRecognition(
    onResult: (transcript: string) => void,
    onError: (err: string) => void,
    lang: string = 'pt-BR'
  ): { stop: () => void } | null {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      onError('Reconhecimento de fala não suportado neste navegador. Utilize o chat por texto.');
      return null;
    }

    try {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = lang;

      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        onResult(transcript);
      };

      recognition.onerror = (event: any) => {
        console.warn('[Speech Recognition Error]:', event.error);
        if (event.error === 'not-allowed') {
          onError('Permissão de microfone negada. Habilite o microfone no navegador.');
        } else if (event.error === 'no-speech') {
          onError('Nenhuma fala detectada. Tente falar novamente mais próximo ao microfone.');
        } else {
          onError(`Erro de áudio: ${event.error}`);
        }
      };

      recognition.start();

      return {
        stop: () => {
          try {
            recognition.stop();
          } catch {}
        },
      };
    } catch (e: any) {
      onError('Não foi possível iniciar o microfone.');
      return null;
    }
  }
}
