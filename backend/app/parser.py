"""Extração de lançamentos a partir de frases em linguagem natural (sem IA).

Usado sempre como base: quando o Gemini está disponível, o resultado dele
é validado e complementado com este; quando não está, este é o resultado.
Princípio: campo que não foi identificado fica vazio (nunca inventado).
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from typing import Optional

from .categories import FALLBACK_CATEGORY
from .dates import date_in_month, month_of


def fold(text: str) -> str:
    """Minúsculas e sem acentos, para comparar palavras-chave."""
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(c for c in normalized if not unicodedata.combining(c)).lower()


@dataclass
class ParsedTransaction:
    title: str
    date: str
    description: str
    amount: Optional[float]
    category: str
    type: str
    missing: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


# ---------------------------------------------------------------------------
# Valor
# ---------------------------------------------------------------------------
_NUM = r"\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?"
_CURRENCY_BEFORE = re.compile(rf"(?:r\$|\$|us\$|€|£)\s*({_NUM})")
_CURRENCY_AFTER = re.compile(rf"\b({_NUM})\s*(?:reais|real|conto|contos|pila|pilas|brl|dolares|dollars|bucks)\b")
_REAIS_E_CENTAVOS = re.compile(r"\b(\d+)\s*(reais|real)?\s*e\s*(\d{1,2})\b\s*(centavos)?")
_DATE_TOKENS = re.compile(r"\b\d{1,2}/\d{1,2}(?:/\d{2,4})?\b|\bdia\s+\d{1,2}\b|\bday\s+\d{1,2}\b")
_NON_MONEY_UNIT = re.compile(
    rf"\b({_NUM})\s*(?:x|vezes|km|l|litros|kg|g|ml|%|h|hs|horas|min|minutos|anos|meses|dias|parcelas|un|unidades)\b"
)
_ANY_NUM = re.compile(rf"\b({_NUM})\b")


def to_decimal(raw: str) -> Optional[Decimal]:
    """'1.250,90' → 1250.90 · '45,5' → 45.50 · '45.50' → 45.50 · '1.250' → 1250."""
    raw = raw.strip()
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?", raw):
        raw = raw.replace(".", "").replace(",", ".")
    else:
        raw = raw.replace(",", ".")
    try:
        value = Decimal(raw).quantize(Decimal("0.01"))
    except InvalidOperation:
        return None
    # "NaN" passa pelo quantize e quebraria a comparação abaixo (InvalidOperation → erro 500).
    return value if value.is_finite() and value > 0 else None


def extract_amount(text: str) -> Optional[Decimal]:
    # Remove datas ("dia 15", "10/11") para que não sejam confundidas com valores.
    t = _DATE_TOKENS.sub(" ", fold(text))

    # Valor falado: "32 e 50", "32 reais e 50 centavos".
    match = _REAIS_E_CENTAVOS.search(t)
    if match and (match.group(2) or match.group(4) or len(match.group(3)) == 2):
        return to_decimal(f"{match.group(1)},{match.group(3).zfill(2)}")

    for pattern in (_CURRENCY_BEFORE, _CURRENCY_AFTER):
        match = pattern.search(t)
        if match:
            return to_decimal(match.group(1))

    # Sem marcador de moeda: ignora números com unidade (km, litros, %, ...).
    cleaned = _NON_MONEY_UNIT.sub(" ", t)
    match = _ANY_NUM.search(cleaned)
    return to_decimal(match.group(1)) if match else None


# ---------------------------------------------------------------------------
# Data
# ---------------------------------------------------------------------------
_WEEKDAYS = {
    "segunda": 0, "terca": 1, "quarta": 2, "quinta": 3, "sexta": 4, "sabado": 5, "domingo": 6,
    "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3, "friday": 4, "saturday": 5, "sunday": 6,
}


def extract_date(text: str, today: date) -> date:
    t = fold(text)
    if re.search(r"\banteontem\b", t):
        return today - timedelta(days=2)
    if re.search(r"\b(ontem|yesterday)\b", t):
        return today - timedelta(days=1)
    if re.search(r"\b(hoje|today|agora)\b", t):
        return today

    match = re.search(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b", t)
    if match:
        day, mon = int(match.group(1)), int(match.group(2))
        year = int(match.group(3)) if match.group(3) else today.year
        if year < 100:
            year += 2000
        try:
            return date(year, mon, day)
        except ValueError:
            pass

    match = re.search(r"\b(?:dia|day)\s+(\d{1,2})\b", t)
    if match:
        return date_in_month(month_of(today), int(match.group(1)))

    for name, weekday in _WEEKDAYS.items():
        if re.search(rf"\b{name}(?:-feira)?\b", t):
            delta = (today.weekday() - weekday) % 7 or 7
            return today - timedelta(days=delta)

    return today


# ---------------------------------------------------------------------------
# Tipo, categoria e título
# ---------------------------------------------------------------------------
# (radical sem acento, título sugerido). A ordem importa: a primeira correspondência vence.
_INCOME_KEYWORDS: list[tuple[str, str, str]] = [
    ("salario", "Salário", "Salário"),
    ("pagamento do mes", "Salário", "Salário"),
    ("freela", "Freelance", "Freelance"),
    ("freelance", "Freelance", "Freelance"),
    ("projeto", "Freelance", "Projeto"),
    ("cliente", "Freelance", "Pagamento de cliente"),
    ("rendimento", "Rendimentos", "Rendimentos"),
    ("dividendo", "Rendimentos", "Dividendos"),
    ("juros", "Rendimentos", "Juros"),
    ("reembolso", "Outros ganhos", "Reembolso"),
    ("bonus", "Salário", "Bônus"),
    ("venda", "Outros ganhos", "Venda"),
]
_INCOME_TRIGGERS = ("recebi", "ganhei", "caiu", "entrou", "deposit", "receita", "salario", "freela",
                    "rendimento", "dividendo", "reembolso", "received", "salary", "earned")

_FIXED_KEYWORDS: list[tuple[str, str, str]] = [
    ("aluguel", "Moradia", "Aluguel"),
    ("condominio", "Moradia", "Condomínio"),
    ("iptu", "Moradia", "IPTU"),
    ("financiamento", "Moradia", "Financiamento"),
    ("conta de luz", "Contas de consumo", "Conta de luz"),
    ("energia", "Contas de consumo", "Conta de energia"),
    ("conta de agua", "Contas de consumo", "Conta de água"),
    ("conta de gas", "Contas de consumo", "Conta de gás"),
    ("internet", "Internet & telefonia", "Internet"),
    ("plano de celular", "Internet & telefonia", "Plano de celular"),
    ("telefone", "Internet & telefonia", "Telefone"),
    ("plano de saude", "Saúde & convênio", "Plano de saúde"),
    ("convenio", "Saúde & convênio", "Convênio"),
    ("academia", "Saúde & convênio", "Academia"),
    ("mensalidade", "Educação", "Mensalidade"),
    ("faculdade", "Educação", "Faculdade"),
    ("escola", "Educação", "Escola"),
    ("curso", "Educação", "Curso"),
    ("netflix", "Assinaturas", "Netflix"),
    ("spotify", "Assinaturas", "Spotify"),
    ("streaming", "Assinaturas", "Streaming"),
    ("assinatura", "Assinaturas", "Assinatura"),
    ("seguro", "Outros fixos", "Seguro"),
]

_VARIABLE_KEYWORDS: list[tuple[str, str, str]] = [
    ("almoc", "Alimentação", "Almoço"),
    ("jantar", "Alimentação", "Jantar"),
    ("janta", "Alimentação", "Jantar"),
    ("lanche", "Alimentação", "Lanche"),
    ("cafe", "Alimentação", "Café"),
    ("restaurante", "Alimentação", "Restaurante"),
    ("ifood", "Alimentação", "iFood"),
    ("padaria", "Alimentação", "Padaria"),
    ("pizza", "Alimentação", "Pizza"),
    ("lunch", "Alimentação", "Lunch"),
    ("dinner", "Alimentação", "Dinner"),
    ("supermercado", "Supermercado", "Supermercado"),
    ("mercado", "Supermercado", "Mercado"),
    ("feira", "Supermercado", "Feira"),
    ("atacad", "Supermercado", "Atacado"),
    ("groceries", "Supermercado", "Groceries"),
    ("uber", "Transporte & combustível", "Uber"),
    ("99$", "Transporte & combustível", "Corrida 99"),
    ("taxi$", "Transporte & combustível", "Táxi"),
    ("gasolina", "Transporte & combustível", "Gasolina"),
    ("combustivel", "Transporte & combustível", "Combustível"),
    ("abasteci", "Transporte & combustível", "Combustível"),
    ("posto", "Transporte & combustível", "Posto de combustível"),
    ("onibus", "Transporte & combustível", "Ônibus"),
    ("metro$", "Transporte & combustível", "Metrô"),
    ("estacionamento", "Transporte & combustível", "Estacionamento"),
    ("pedagio", "Transporte & combustível", "Pedágio"),
    ("farmacia", "Farmácia & saúde", "Farmácia"),
    ("remedio", "Farmácia & saúde", "Remédio"),
    ("medico", "Farmácia & saúde", "Consulta médica"),
    ("consulta", "Farmácia & saúde", "Consulta"),
    ("exame", "Farmácia & saúde", "Exame"),
    ("dentista", "Farmácia & saúde", "Dentista"),
    ("cinema", "Lazer", "Cinema"),
    ("show$", "Lazer", "Show"),
    ("festa", "Lazer", "Festa"),
    ("bar$", "Lazer", "Bar"),
    ("cerveja", "Lazer", "Cerveja"),
    ("viagem", "Lazer", "Viagem"),
    ("passeio", "Lazer", "Passeio"),
    ("jogo", "Lazer", "Jogo"),
    ("roupa", "Compras", "Roupas"),
    ("tenis", "Compras", "Tênis"),
    ("sapato", "Compras", "Sapato"),
    ("presente", "Compras", "Presente"),
    ("shopping", "Compras", "Compras no shopping"),
    ("loja", "Compras", "Compra em loja"),
    ("amazon", "Compras", "Amazon"),
    ("conserto", "Imprevistos", "Conserto"),
    ("oficina", "Imprevistos", "Oficina"),
    ("multa", "Imprevistos", "Multa"),
    ("emergencia", "Imprevistos", "Emergência"),
    ("imprevisto", "Imprevistos", "Imprevisto"),
]


def _find(keywords: list[tuple[str, str, str]], folded: str) -> Optional[tuple[str, str]]:
    for stem, category, title in keywords:
        # Radical terminado em "$" exige a palavra inteira (ex.: "bar" não casa com "barato").
        pattern = rf"\b{re.escape(stem[:-1])}\b" if stem.endswith("$") else rf"\b{re.escape(stem)}"
        if re.search(pattern, folded):
            return category, title
    return None


def classify(text: str) -> tuple[str, Optional[str], Optional[str]]:
    """Devolve (tipo, categoria, título sugerido)."""
    t = fold(text).replace("-feira", "")
    if any(re.search(rf"\b{trigger}", t) for trigger in _INCOME_TRIGGERS):
        found = _find(_INCOME_KEYWORDS, t)
        return "income", (found[0] if found else None), (found[1] if found else None)
    found = _find(_FIXED_KEYWORDS, t)
    if found:
        return "fixed", found[0], found[1]
    found = _find(_VARIABLE_KEYWORDS, t)
    if found:
        return "variable", found[0], found[1]
    return "variable", None, None


_STOPWORDS = {
    "gastei", "paguei", "comprei", "recebi", "ganhei", "no", "na", "nos", "nas", "de", "do", "da", "dos",
    "das", "um", "uma", "o", "a", "os", "as", "em", "com", "por", "pra", "para", "hoje", "ontem", "reais",
    "real", "r", "e", "i", "spent", "paid", "on", "for", "the", "at", "today", "yesterday", "meu", "minha",
}


def _fallback_title(text: str) -> str:
    words = [w for w in re.findall(r"[A-Za-zÀ-ÿ]+", text) if fold(w) not in _STOPWORDS and len(w) > 1]
    title = " ".join(words[:4]).strip()
    return (title[:1].upper() + title[1:])[:80] if title else ""


def parse_text(text: str, today: date) -> ParsedTransaction:
    text = " ".join(text.split())
    tx_type, category, title = classify(text)
    amount = extract_amount(text)
    when = extract_date(text, today)

    title = title or _fallback_title(text)
    missing = []
    if amount is None:
        missing.append("amount")
    if not title:
        missing.append("title")
    if category is None:
        missing.append("category")

    return ParsedTransaction(
        title=title,
        date=when.isoformat(),
        description=text[:500],
        amount=float(amount) if amount is not None else None,
        category=category or FALLBACK_CATEGORY[tx_type],
        type=tx_type,
        missing=missing,
    )
