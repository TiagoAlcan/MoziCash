"""Ponto de entrada da API na Vercel (função Python serverless).

A Vercel encaminha /api/* para cá (ver vercel.json); o FastAPI recebe o
caminho original e resolve as rotas normalmente.
"""

from backend.app.main import app  # noqa: F401
