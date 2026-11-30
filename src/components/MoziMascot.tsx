import React from 'react';

interface MoziMascotProps {
  size?: number;
  /** Boca animada (quando o Mozi "fala" ou está ouvindo). */
  talking?: boolean;
  /** Acena com o bracinho. */
  waving?: boolean;
  className?: string;
}

/** Mozi: uma notinha de dinheiro sorridente que flutua, pisca e acena. Puramente decorativo. */
export const MoziMascot: React.FC<MoziMascotProps> = ({ size = 64, talking = false, waving = true, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    aria-hidden="true"
    className={`mozi-float ${className}`}
    style={{ overflow: 'visible' }}
  >
    {/* sombra */}
    <ellipse cx="50" cy="95" rx="26" ry="4" fill="#000" opacity="0.12" />
    {/* bracinho esquerdo (parado) */}
    <path d="M14 58 Q4 62 8 72" stroke="#17704a" strokeWidth="5" strokeLinecap="round" fill="none" />
    {/* bracinho direito (acenando) */}
    <g className={waving ? 'mozi-arm' : undefined}>
      <path d="M86 56 Q98 48 94 36" stroke="#17704a" strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="94" cy="34" r="4.5" fill="#1e8a5a" />
    </g>
    {/* perninhas */}
    <path d="M38 84 L36 92 M62 84 L64 92" stroke="#17704a" strokeWidth="5" strokeLinecap="round" />
    {/* corpo: a cédula */}
    <rect x="12" y="22" width="76" height="64" rx="12" fill="#2fa36b" />
    <rect x="17" y="27" width="66" height="54" rx="8" fill="none" stroke="#bfe8cf" strokeWidth="2" strokeDasharray="4 3" />
    {/* "moedinha" no canto com o cifrão */}
    <circle cx="74" cy="34" r="7" fill="#f5d77a" stroke="#c99a1e" strokeWidth="1.5" />
    <text x="74" y="38" textAnchor="middle" fontSize="10" fontWeight="800" fill="#8a6410" fontFamily="system-ui, sans-serif">
      $
    </text>
    {/* olhos */}
    <g className="mozi-eye">
      <ellipse cx="38" cy="50" rx="5" ry="6.5" fill="#0f2a1c" />
      <ellipse cx="62" cy="50" rx="5" ry="6.5" fill="#0f2a1c" />
      <circle cx="40" cy="47.5" r="1.8" fill="#fff" />
      <circle cx="64" cy="47.5" r="1.8" fill="#fff" />
    </g>
    {/* bochechas */}
    <ellipse cx="29" cy="61" rx="5" ry="3" fill="#ff8fa3" opacity="0.7" />
    <ellipse cx="71" cy="61" rx="5" ry="3" fill="#ff8fa3" opacity="0.7" />
    {/* boca */}
    {talking ? (
      <ellipse className="mozi-mouth-talk" cx="50" cy="65" rx="5" ry="3" fill="#0f2a1c" />
    ) : (
      <path d="M43 62 Q50 70 57 62" stroke="#0f2a1c" strokeWidth="3" strokeLinecap="round" fill="none" />
    )}
  </svg>
);
