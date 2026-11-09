import React, { useState } from 'react';
import { Loader2, LogIn, UserPlus, AlertCircle, Check } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase.ts';
import { Wordmark } from './Wordmark.tsx';

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const translateError = (message: string): string => {
    if (/invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.';
    if (/email not confirmed/i.test(message)) return 'Confirme seu e-mail pelo link enviado antes de entrar.';
    if (/already registered/i.test(message)) return 'Este e-mail já está cadastrado. Faça login.';
    if (/password should be at least/i.test(message)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/rate limit/i.test(message)) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
    return message;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          setInfo('Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme e depois faça login.');
          setMode('login');
        }
      }
    } catch (err: any) {
      setError(translateError(err?.message || 'Não foi possível autenticar.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-app">
      <div className="w-full max-w-sm rounded-2xl border border-ink/10 bg-surface p-6 sm:p-8 space-y-6">
        <div className="space-y-3">
          <Wordmark />
          <p className="text-2xl font-bold tracking-[-0.02em] text-fg leading-tight">
            Saiba, em qualquer dia do mês, quanto ainda pode gastar.
          </p>
          <p className="text-sm text-slate-400">Registre um gasto em segundos, por voz ou por texto.</p>
        </div>

        {!isSupabaseConfigured ? (
          <div className="p-3 rounded-lg bg-warn-500/10 border border-warn-500/30 text-warn-200 text-xs leading-relaxed">
            O Supabase ainda não foi configurado. Preencha <code>VITE_SUPABASE_URL</code> e{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> no arquivo <code>.env</code> e reinicie o <code>npm run dev</code>.
            Veja <code>docs/05-guia-de-configuracao.md</code>.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-ink/5">
              {(['login', 'signup'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-md cursor-pointer ${
                    mode === m ? 'bg-surface text-fg shadow-sm' : 'text-slate-400 hover:text-fg'
                  }`}
                >
                  {m === 'login' ? 'Entrar' : 'Criar conta'}
                </button>
              ))}
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-danger-500/15 border border-danger-500/30 text-danger-300 text-xs flex gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {info && (
              <div className="p-3 rounded-lg bg-income-500/15 border border-income-500/30 text-income-300 text-xs flex gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-300 mb-1.5">
                  E-mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-app border border-ink/10 rounded-lg px-3 py-2.5 text-base text-fg focus:outline-none focus:border-accent-500"
                />
              </div>
              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Senha
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-app border border-ink/10 rounded-lg px-3 py-2.5 text-base text-fg focus:outline-none focus:border-accent-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : mode === 'login' ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{mode === 'login' ? 'Entrar' : 'Criar conta'}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
