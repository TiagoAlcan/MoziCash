import React, { useState } from 'react';
import { Loader2, Check, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import { Wordmark } from './Wordmark.tsx';

const MIN_PASSWORD = 8;

/** Aberta quando a pessoa chega pelo link "Esqueci minha senha" do e-mail. */
export const NewPasswordScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = password.length >= MIN_PASSWORD;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) setError(/should be at least|weak/i.test(error.message) ? `Use pelo menos ${MIN_PASSWORD} caracteres.` : error.message);
    else onDone();
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-app">
      <form onSubmit={save} className="w-full max-w-sm rounded-2xl border border-ink/10 bg-surface p-6 sm:p-8 space-y-5">
        <Wordmark />
        <div>
          <h1 className="text-xl font-bold text-fg">Crie sua nova senha</h1>
          <p className="text-sm text-slate-400 mt-1">Depois de salvar, você entra direto no app.</p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger-300 flex gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            {error}
          </p>
        )}
        <div>
          <label htmlFor="new-password" className="block text-sm font-medium text-slate-300 mb-1.5">
            Nova senha
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              autoFocus
              required
              minLength={MIN_PASSWORD}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-app border border-ink/10 rounded-lg pl-3 pr-11 py-2.5 text-base text-fg focus:outline-none focus:border-accent-500"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-fg cursor-pointer"
            >
              {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className={`mt-1.5 text-sm flex items-center gap-1.5 ${ok ? 'text-accent-400' : 'text-slate-400'}`}>
            {ok ? <Check className="w-3.5 h-3.5" /> : <span className="w-3.5 h-3.5 rounded-full border border-current" />}
            Pelo menos {MIN_PASSWORD} caracteres
          </p>
        </div>
        <button
          type="submit"
          disabled={!ok || loading}
          className="w-full py-2.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          Salvar nova senha
        </button>
      </form>
    </div>
  );
};
