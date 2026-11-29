"""Escolha entre Gemini Flash e Flash Lite (custo x volume) e troca automática em falhas."""

from datetime import date
from types import SimpleNamespace

import pytest

from backend.app.ai import GeminiClient, ModelRouter, _AiTransaction
from backend.app.config import Settings

FLASH, LITE = "gemini-flash-latest", "gemini-flash-lite-latest"


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_low_volume_uses_flash_then_switches_to_lite():
    clock = Clock()
    router = ModelRouter(FLASH, LITE, flash_rpm=3, clock=clock)
    for _ in range(3):
        assert router.plan()[0] == FLASH
        router.record_call(FLASH)
    assert router.plan()[0] == LITE  # passou do limite por minuto
    clock.now += 61
    assert router.plan()[0] == FLASH  # janela de 60 s liberou o Flash de novo


def test_quota_error_puts_model_in_cooldown():
    clock = Clock()
    router = ModelRouter(FLASH, LITE, flash_rpm=10, clock=clock)
    router.record_failure(FLASH, 429)
    assert router.plan() == [LITE]
    clock.now += 61
    assert router.plan()[0] == FLASH


def test_non_quota_error_does_not_cool_down():
    router = ModelRouter(FLASH, LITE, flash_rpm=10, clock=Clock())
    router.record_failure(FLASH, 400)
    assert router.plan()[0] == FLASH


class QuotaError(Exception):
    def __init__(self, code):
        super().__init__(f"HTTP {code}")
        self.code = code


def _client_with(responses):
    """GeminiClient com um cliente falso: cada chamada consome a próxima resposta da lista."""
    settings = Settings(gemini_api_key="", gemini_model=FLASH, gemini_lite_model=LITE, gemini_flash_rpm=8, ai_timeout_seconds=5)
    client = GeminiClient(settings)
    calls = []

    async def generate_content(model, contents, config):
        calls.append(model)
        result = responses.pop(0)
        if isinstance(result, Exception):
            raise result
        return SimpleNamespace(text=result)

    client._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate_content)))
    return client, calls


@pytest.mark.anyio
async def test_falls_back_to_lite_when_flash_hits_quota():
    client, calls = _client_with([QuotaError(429), '{"ok": true}'])
    assert await client._generate("p", _AiTransaction) == {"ok": True}
    assert calls == [FLASH, LITE]


@pytest.mark.anyio
async def test_returns_none_when_both_models_fail_so_rules_take_over():
    client, calls = _client_with([QuotaError(429), QuotaError(503)])
    assert await client._generate("p", _AiTransaction) is None
    assert calls == [FLASH, LITE]


@pytest.mark.anyio
async def test_invalid_key_does_not_retry():
    client, calls = _client_with([QuotaError(400)])
    assert await client._generate("p", _AiTransaction) is None
    assert calls == [FLASH]


@pytest.mark.anyio
async def test_read_receipt_sends_image_and_prompt():
    client, calls = _client_with(['{"is_receipt": true, "items": []}'])
    seen = {}

    async def generate_content(model, contents, config):
        seen["contents"] = contents
        return SimpleNamespace(text='{"is_receipt": true, "items": []}')

    client._client.aio.models.generate_content = generate_content
    result = await client.read_receipt(b"\xff\xd8\xffimg", "image/jpeg", date(2026, 11, 20), "pt")
    assert result == {"is_receipt": True, "items": []}
    image, prompt = seen["contents"]
    assert image.inline_data.data == b"\xff\xd8\xffimg" and image.inline_data.mime_type == "image/jpeg"
    assert "Supermercado" in prompt and "2026-11-20" in prompt
