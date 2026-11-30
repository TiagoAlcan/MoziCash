"""Configuração lida de variáveis de ambiente (arquivo .env na raiz do projeto)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")


def _env(*names: str, default: str = "") -> str:
    """Primeiro valor não vazio entre as variáveis informadas, ignorando placeholders do .env.example."""
    for name in names:
        value = os.getenv(name, "").strip()
        if value and not value.startswith(("MY_", "cole-")) and "SEU-PROJETO" not in value:
            return value
    return default


@dataclass(frozen=True)
class Settings:
    supabase_url: str = field(default_factory=lambda: _env("SUPABASE_URL", "VITE_SUPABASE_URL").rstrip("/"))
    supabase_anon_key: str = field(default_factory=lambda: _env("SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"))
    gemini_api_key: str = field(default_factory=lambda: _env("GEMINI_API_KEY"))
    gemini_model: str = field(default_factory=lambda: _env("GEMINI_MODEL", default="gemini-flash-latest"))
    # Modelo mais barato, usado quando o volume passa do limite do Flash ou quando ele falha por cota.
    gemini_lite_model: str = field(default_factory=lambda: _env("GEMINI_LITE_MODEL", default="gemini-flash-lite-latest"))
    # Quantas chamadas por minuto (por instância do servidor) podem ir para o Flash; o excedente vai para o Lite.
    gemini_flash_rpm: int = field(default_factory=lambda: int(_env("GEMINI_FLASH_RPM", default="8")))
    ai_timeout_seconds: float = field(default_factory=lambda: float(_env("AI_TIMEOUT_SECONDS", default="10")))
    # Ler a foto de uma nota leva mais tempo que interpretar uma frase (limite da função na Vercel: 30 s).
    receipt_timeout_seconds: float = field(default_factory=lambda: float(_env("RECEIPT_TIMEOUT_SECONDS", default="25")))
    # Áudio: transcrição + extração na mesma chamada.
    voice_timeout_seconds: float = field(default_factory=lambda: float(_env("VOICE_TIMEOUT_SECONDS", default="20")))
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(
            o.strip() for o in _env("CORS_ORIGINS", default="http://localhost:5173").split(",") if o.strip()
        )
    )
    dist_dir: Path = ROOT_DIR / "dist"

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_anon_key)

    @property
    def ai_enabled(self) -> bool:
        return bool(self.gemini_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
