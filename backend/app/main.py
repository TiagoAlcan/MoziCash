"""Aplicação FastAPI do MoziCash.

Executar (na raiz do projeto):  uvicorn backend.app.main:app --reload --port 8000
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .ai import GeminiClient
from .config import get_settings
from .db import DatabaseError
from .routers import analysis, assistant, budgets, meta, receipts, recurring, transactions

logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")
log = logging.getLogger("mozicash")


def _ensure_state(app: FastAPI) -> None:
    """Cria o cliente HTTP e o cliente de IA, se ainda não existirem.

    Chamado no início do servidor (lifespan) e também a cada requisição: em
    ambientes serverless (Vercel) o evento de início pode não ser executado.
    """
    if getattr(app.state, "http", None) is not None:
        return
    settings = get_settings()
    app.state.http = httpx.AsyncClient(timeout=httpx.Timeout(10.0))
    app.state.ai = GeminiClient(settings)
    if not settings.supabase_configured:
        log.warning("Supabase NÃO configurado — preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env")
    log.info("IA (Gemini): %s", "ativa" if app.state.ai.enabled else "desativada — usando apenas regras locais")


@asynccontextmanager
async def lifespan(app: FastAPI):
    _ensure_state(app)
    try:
        yield
    finally:
        http = getattr(app.state, "http", None)
        if http is not None:
            await http.aclose()
            app.state.http = None


def _validation_message(exc: RequestValidationError) -> str:
    messages = []
    for err in exc.errors():
        field = ".".join(str(p) for p in err.get("loc", []) if p not in ("body", "query"))
        msg = str(err.get("msg", "")).removeprefix("Value error, ")
        messages.append(f"{field}: {msg}" if field else msg)
    return "; ".join(messages) or "Dados inválidos."


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="MoziCash API", version="1.0.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def _state(request: Request, call_next):
        _ensure_state(request.app)
        return await call_next(request)

    @app.exception_handler(DatabaseError)
    async def _db_error(_: Request, exc: DatabaseError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": _validation_message(exc)})

    for module in (meta, transactions, recurring, budgets, analysis, assistant, receipts):
        app.include_router(module.router)

    # Em produção, o mesmo servidor entrega o frontend compilado (npm run build → dist/).
    dist = settings.dist_dir
    if (dist / "index.html").exists():
        if (dist / "assets").exists():
            app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        async def spa(path: str):
            if path.startswith("api/"):
                return JSONResponse(status_code=404, content={"detail": "Rota não encontrada."})
            candidate = (dist / path).resolve()
            if path and candidate.is_file() and dist.resolve() in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(dist / "index.html")

    return app


app = create_app()
