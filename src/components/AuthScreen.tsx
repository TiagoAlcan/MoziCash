import React, { useEffect, useState } from 'react';
import { Loader2, AlertCircle, Check, Eye, EyeOff, Mail } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase.ts';
import { Wordmark } from './Wordmark.tsx';

type Mode = 'signup' | 'login' | 'forgot' | 'check-email';

/** Marca que este aparelho já entrou alguma vez: a tela abre em "Entrar" em vez de "Criar conta". */
export const HAS_ACCOUNT_KEY = 'mozicash_has_account';
const MIN_PASSWORD = 8;
const RESEND_COOLDOWN = 60;

const hasAccountOnDevice = (): boolean => {
  try {
    return localStorage.getItem(HAS_ACCOUNT_KEY) === '1';
  } catch {
    return false;
  }
};

const translateError = (message: string): string => {
  if (/invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos. Confira e tente de novo.';
  if (/email not confirmed/i.test(message)) return 'Seu e-mail ainda não foi confirmado. Abra o link que enviamos.';
  if (/already registered|already been registered/i.test(message)) return 'Este e-mail já tem conta. Use a aba Entrar.';
  if (/password should be at least|weak password/i.test(message))
    return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (/rate limit|too many/i.test(message)) return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
  if (/invalid email|unable to validate email/i.test(message)) return 'Este e-mail não parece válido. Confira se digitou certo.';
  return message;
};

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<Mode>(() => (hasAccountOnDevice() ? 'login' : 'signup'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [unconfirmed, setUnconfirmed] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const go = (next: Mode) => {
    setMode(next);
    setError(null);
    setInfo(null);
    setUnconfirmed(false);
  };

  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;

  const resendConfirmation = async () => {
    setError(null);
    setInfo(null);
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo } });
    if (error) setError(translateError(error.message));
    else {
      setInfo('Enviamos um novo link. Pode levar alguns minutos para chegar.');
      setCooldown(RESEND_COOLDOWN);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setUnconfirmed(false);
    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (/email not confirmed/i.test(error.message)) setUnconfirmed(true);
          throw error;
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        // Com a proteção contra enumeração do Supabase, um e-mail já cadastrado volta sem identidades.
        if (data.user && data.user.identities?.length === 0) {
          throw new Error('already registered');
        }
        if (!data.session) {
          setMode('check-email');
          setCooldown(RESEND_COOLDOWN);
        }
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        setInfo('Se houver uma conta com este e-mail, você vai receber um link para criar uma nova senha.');
      }
    } catch (err: any) {
      setError(translateError(err?.message || 'Não foi possível entrar agora. Tente de novo.'));
    } finally {
      setLoading(false);
    }
  };

  const passwordOk = password.length >= MIN_PASSWORD;
  const submitLabel = mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link';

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
        ) : mode === 'check-email' ? (
          <div className="space-y-4" role="status">
            <div className="flex items-start gap-3">
              <span className="p-2 rounded-lg bg-accent-950 text-accent-300 shrink-0">
                <Mail className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-fg">Confirme seu e-mail</h2>
                <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                  Enviamos um link para <strong className="text-fg break-words">{email}</strong>. Abra o e-mail e toque no link de
                  confirmação. Você volta para cá já com a conta pronta.
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-400">Não chegou em 2 minutos? Olhe a caixa de spam ou promoções.</p>
            {error && <p className="text-sm text-danger-300">{error}</p>}
            {info && <p className="text-sm text-accent-300">{info}</p>}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={resendConfirmation}
                disabled={cooldown > 0}
                className="w-full py-2.5 rounded-lg border border-ink/15 text-sm font-semibold text-fg hover:bg-ink/5 disabled:opacity-50 cursor-pointer"
              >
                {cooldown > 0 ? `Reenviar e-mail em ${cooldown}s` : 'Reenviar e-mail'}
              </button>
              <button
                type="button"
                onClick={() => go('login')}
                className="w-full py-2.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold cursor-pointer"
              >
                Já confirmei, quero entrar
              </button>
            </div>
          </div>
        ) : (
          <>
            {mode !== 'forgot' ? (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-ink/5" role="tablist">
                {(['signup', 'login'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => go(m)}
                    className={`py-2 text-sm font-semibold rounded-md cursor-pointer ${
                      mode === m ? 'bg-surface text-fg shadow-sm' : 'text-slate-400 hover:text-fg'
                    }`}
                  >
                    {m === 'login' ? 'Entrar' : 'Criar conta'}
                  </button>
                ))}
              </div>
            ) : (
              <div>
                <h2 className="text-lg font-bold text-fg">Criar uma nova senha</h2>
                <p className="text-sm text-slate-400 mt-1">Informe o e-mail da sua conta. Enviaremos um link para trocar a senha.</p>
              </div>
            )}

            {error && (
              <div role="alert" className="p-3 rounded-lg bg-danger-500/15 border border-danger-500/30 text-danger-300 text-sm flex gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span>{error}</span>
                  {unconfirmed && (
                    <button
                      type="button"
                      onClick={resendConfirmation}
                      disabled={cooldown > 0}
                      className="block underline font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {cooldown > 0 ? `Reenviar link em ${cooldown}s` : 'Reenviar link de confirmação'}
                    </button>
                  )}
                </div>
              </div>
            )}
            {info && (
              <div role="status" className="p-3 rounded-lg bg-accent-500/15 border border-accent-500/30 text-accent-300 text-sm flex gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{info}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-300 mb-1.5">
                  E-mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value.trim())}
                  className="w-full bg-app border border-ink/10 rounded-lg px-3 py-2.5 text-base text-fg focus:outline-none focus:border-accent-500"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <label htmlFor="auth-password" className="block text-sm font-medium text-slate-300">
                      {mode === 'signup' ? 'Crie uma senha' : 'Senha'}
                    </label>
                    {mode === 'login' && (
                      <button type="button" onClick={() => go('forgot')} className="text-sm text-accent-400 hover:underline cursor-pointer">
                        Esqueci minha senha
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'signup' ? MIN_PASSWORD : undefined}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      aria-describedby={mode === 'signup' ? 'auth-password-rule' : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-app border border-ink/10 rounded-lg pl-3 pr-11 py-2.5 text-base text-fg focus:outline-none focus:border-accent-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-fg cursor-pointer rounded-r-lg"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {mode === 'signup' && (
                    <p
                      id="auth-password-rule"
                      className={`mt-1.5 text-sm flex items-center gap-1.5 ${passwordOk ? 'text-accent-400' : 'text-slate-400'}`}
                    >
                      {passwordOk ? <Check className="w-3.5 h-3.5" /> : <span className="w-3.5 h-3.5 rounded-full border border-current" />}
                      Pelo menos {MIN_PASSWORD} caracteres
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || (mode === 'signup' && !passwordOk)}
                className="w-full py-2.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{submitLabel}</span>
              </button>
            </form>

            {mode === 'signup' && (
              <p className="text-sm text-slate-400 text-center">
                Já tem conta?{' '}
                <button type="button" onClick={() => go('login')} className="text-accent-400 font-semibold hover:underline cursor-pointer">
                  Entrar
                </button>
              </p>
            )}
            {mode === 'forgot' && (
              <button type="button" onClick={() => go('login')} className="w-full text-sm text-accent-400 hover:underline cursor-pointer">
                Voltar para Entrar
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
