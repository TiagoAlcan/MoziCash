"""Assistente por chat e voz: transcrição, correções sobre o rascunho e conferência dos dados."""

import base64
import io
import wave
from datetime import date, timedelta

TODAY = date.today()


def _wav(seconds: float = 0.5) -> str:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\x00\x00" * int(16000 * seconds))
    return base64.b64encode(buffer.getvalue()).decode()


class FakeAI:
    enabled = True

    def __init__(self, result):
        self.result = result
        self.calls = []

    async def parse_audio(self, audio, mime_type, today, lang, previous=None):
        self.calls.append(("audio", audio[:4], mime_type, previous))
        return self.result

    async def parse_transaction(self, text, today, lang, previous=None):
        self.calls.append(("text", text, previous))
        return self.result


def _ai(**overrides):
    data = {
        "transcript": "gastei 32 reais no almoço hoje",
        "title": "Almoço",
        "date": TODAY.isoformat(),
        "description": "gastei 32 reais no almoço hoje",
        "amount": 32.0,
        "category": "Alimentação",
        "type": "variable",
        "doubts": [],
        "is_correction": False,
    }
    return {**data, **overrides}


def test_voice_transcribes_and_extracts(client):
    client.app.state.ai = FakeAI(_ai())
    res = client.post("/api/assistant/voice", json={"audio": _wav(), "today": TODAY.isoformat()})
    assert res.status_code == 200
    body = res.json()
    assert body["transcript"] == "gastei 32 reais no almoço hoje"
    assert body["data"]["amount"] == 32.0
    assert body["data"]["category"] == "Alimentação"
    assert body["data"]["description"] == body["transcript"]
    assert body["checks"] == []
    assert client.app.state.ai.calls[0][1:3] == (b"RIFF", "audio/wav")


def test_voice_rejects_non_wav_and_empty_speech(client):
    client.app.state.ai = FakeAI(_ai())
    not_wav = base64.b64encode(b"OggS" + b"\x00" * 300).decode()
    assert client.post("/api/assistant/voice", json={"audio": not_wav}).status_code == 422
    assert client.app.state.ai.calls == []

    client.app.state.ai = FakeAI(_ai(transcript="  "))
    res = client.post("/api/assistant/voice", json={"audio": _wav()})
    assert res.status_code == 422
    assert "fala" in res.json()["detail"]


def test_voice_without_ai_returns_503_so_the_app_can_fall_back(client):
    # Sem GEMINI_API_KEY (fixture padrão) o app usa o reconhecimento do navegador.
    assert client.post("/api/assistant/voice", json={"audio": _wav()}).status_code == 503


def test_voice_when_ai_fails(client):
    client.app.state.ai = FakeAI(None)
    assert client.post("/api/assistant/voice", json={"audio": _wav()}).status_code == 502


def test_checks_flag_amount_that_does_not_match_the_sentence(client):
    client.app.state.ai = FakeAI(_ai(amount=320.0, description="almoço 32 reais"))
    res = client.post("/api/assistant/parse", json={"text": "almoço 32 reais", "today": TODAY.isoformat()}).json()
    assert any("32.00" in c for c in res["checks"])


def test_checks_include_future_date_missing_amount_and_ai_doubts(client):
    future = (TODAY + timedelta(days=10)).isoformat()
    client.app.state.ai = FakeAI(_ai(amount=None, date=future, doubts=["Há dois gastos na mesma frase."]))
    res = client.post("/api/assistant/parse", json={"text": "almoço e cinema", "today": TODAY.isoformat()}).json()
    checks = " | ".join(res["checks"])
    assert "valor" in checks and "futuro" in checks and "dois gastos" in checks


def test_correction_is_sent_to_ai_with_the_current_draft(client):
    client.app.state.ai = FakeAI(_ai(amount=45.0, is_correction=True))
    previous = {"type": "variable", "title": "Almoço", "date": TODAY.isoformat(), "amount": 32, "category": "Alimentação"}
    res = client.post("/api/assistant/parse", json={"text": "na verdade foi 45", "previous": previous}).json()
    assert res["correction"] is True
    assert res["data"]["amount"] == 45.0
    assert res["checks"] == []  # o 45 da correção não é tratado como divergência
    assert client.app.state.ai.calls[0][2]["amount"] == 32.0


def test_rule_correction_without_ai_keeps_the_rest_of_the_draft(client):
    previous = {"type": "variable", "title": "Almoço", "date": TODAY.isoformat(), "amount": 32, "category": "Alimentação"}
    res = client.post("/api/assistant/parse", json={"text": "na verdade foi 45 reais", "previous": previous}).json()
    assert res["source"] == "regras" and res["correction"] is True
    assert res["data"]["amount"] == 45.0
    assert res["data"]["title"] == "Almoço" and res["data"]["category"] == "Alimentação"

    # Uma frase com outro item vira lançamento novo, não correção.
    res = client.post("/api/assistant/parse", json={"text": "gastei 40 no uber", "previous": previous}).json()
    assert res["correction"] is False
    assert res["data"]["category"] == "Transporte & combustível"
