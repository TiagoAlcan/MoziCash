import React from 'react';

/** Marca do MoziCash: uma cédula estilizada + o nome. */
export const Wordmark: React.FC<{ showName?: boolean; className?: string }> = ({ showName = true, className = '' }) => (
  <span className={`inline-flex items-center gap-2 ${className}`}>
    <svg viewBox="0 0 28 18" className="w-7 h-[18px] shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="26" height="16" rx="2.5" fill="var(--color-accent-500)" />
      <circle cx="14" cy="9" r="4" fill="none" stroke="var(--mz-app)" strokeWidth="1.6" />
      <path d="M5 5v8M23 5v8" stroke="var(--mz-app)" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
    </svg>
    {showName && <span className="text-lg font-extrabold tracking-[-0.02em] text-fg">MoziCash</span>}
  </span>
);
