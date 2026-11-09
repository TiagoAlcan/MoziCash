"""Exportação de relatórios: CSV (planilhas) e PDF."""

from __future__ import annotations

import csv
import io
from datetime import datetime
from typing import Any, Mapping, Sequence

from fpdf import FPDF

from .categories import TOTAL_BUDGET_KEY
from .formatting import format_date, format_money, format_month, format_number

TYPE_LABELS = {
    "pt": {"income": "Receita", "fixed": "Gasto fixo", "variable": "Gasto variável"},
    "en": {"income": "Income", "fixed": "Fixed expense", "variable": "Variable expense"},
}


def _sorted(transactions: Sequence[Mapping[str, Any]]) -> list[Mapping[str, Any]]:
    return sorted(transactions, key=lambda t: (str(t["date"]), str(t.get("created_at", ""))))


_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _safe_cell(value: Any) -> str:
    """Impede que o Excel/LibreOffice interprete texto do usuário como fórmula (CSV injection)."""
    text = str(value)
    return "'" + text if text.startswith(_FORMULA_PREFIXES) else text


def to_csv(transactions: Sequence[Mapping[str, Any]], lang: str = "pt") -> str:
    """CSV com BOM (acentos corretos no Excel). PT: separador ';' e vírgula decimal. Despesas negativas."""
    pt = lang != "en"
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";" if pt else ",", quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    writer.writerow(
        ["Data", "Tipo", "Categoria", "Título", "Descrição", "Valor", "Pago"]
        if pt
        else ["Date", "Type", "Category", "Title", "Description", "Amount", "Paid"]
    )
    labels = TYPE_LABELS["pt" if pt else "en"]
    for t in _sorted(transactions):
        amount = float(t["amount"]) * (1 if t["type"] == "income" else -1)
        number = f"{amount:.2f}".replace(".", ",") if pt else f"{amount:.2f}"
        paid = ""
        if t["type"] == "fixed":
            paid = ("Sim" if t.get("paid") else "Não") if pt else ("Yes" if t.get("paid") else "No")
        writer.writerow(
            [
                str(t["date"])[:10],
                labels.get(t["type"], t["type"]),
                _safe_cell(t["category"]),
                _safe_cell(t["title"]),
                _safe_cell(" ".join(str(t.get("description") or "").split())),
                number,
                paid,
            ]
        )
    return "﻿" + buffer.getvalue()


# ---------------------------------------------------------------------------
# PDF
# ---------------------------------------------------------------------------
_REPLACEMENTS = {"€": "EUR", "—": "-", "–": "-", "“": '"', "”": '"', "‘": "'", "’": "'", "…": "...", "•": "-"}


def _latin1(text: Any) -> str:
    """As fontes padrão do PDF suportam Latin-1 (acentos do português ok); troca o restante."""
    s = str(text)
    for src, dst in _REPLACEMENTS.items():
        s = s.replace(src, dst)
    return s.encode("latin-1", errors="replace").decode("latin-1")


def _fit(pdf: FPDF, text: str, width: float) -> str:
    text = _latin1(text)
    if pdf.get_string_width(text) <= width - 2:
        return text
    while text and pdf.get_string_width(text + "...") > width - 2:
        text = text[:-1]
    return text + "..."


def to_pdf(
    summary: Mapping[str, Any],
    transactions: Sequence[Mapping[str, Any]],
    month: str,
    currency: str = "BRL",
    lang: str = "pt",
) -> bytes:
    pt = lang != "en"

    def L(a: str, b: str) -> str:
        return a if pt else b

    def M(v: Any) -> str:
        return _latin1(format_money(v, currency, lang))

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.set_title(_latin1(f"MoziCash - {format_month(month, lang)}"))
    pdf.add_page()
    width = pdf.w - pdf.l_margin - pdf.r_margin

    # Cabeçalho
    pdf.set_font("Helvetica", "B", 18)
    pdf.cell(0, 9, "MoziCash", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 11)
    pdf.set_text_color(90, 100, 115)
    pdf.cell(0, 6, _latin1(L("Relatório financeiro de ", "Financial report for ") + format_month(month, lang)), new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 6, _latin1(L("Gerado em ", "Generated on ") + datetime.now().strftime("%d/%m/%Y %H:%M" if pt else "%m/%d/%Y %H:%M")), new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(0, 0, 0)
    pdf.ln(4)

    def section(title: str) -> None:
        pdf.ln(2)
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, _latin1(title), new_x="LMARGIN", new_y="NEXT")
        pdf.set_draw_color(200, 205, 215)
        pdf.line(pdf.l_margin, pdf.get_y(), pdf.l_margin + width, pdf.get_y())
        pdf.ln(1)

    def row(cells: list[tuple[str, float, str]], bold: bool = False, fill: bool = False) -> None:
        pdf.set_font("Helvetica", "B" if bold else "", 9)
        if fill:
            pdf.set_fill_color(241, 245, 249)
        for text, w, align in cells:
            pdf.cell(w, 7, _fit(pdf, text, w), border=0, align=align, fill=fill)
        pdf.ln(7)

    # Resumo
    section(L("Resumo do mês", "Monthly summary"))
    rate = summary.get("savings_rate")
    kpis = [
        (L("Receitas", "Income"), M(summary["total_income"])),
        (L("Gastos fixos", "Fixed expenses"), M(summary["total_fixed"])),
        (L("Gastos variáveis", "Variable expenses"), M(summary["total_variable"])),
        (L("Saldo do mês", "Net balance"), M(summary["net_balance"])),
        (L("Saldo livre (receitas - fixos)", "Free cash (income - fixed)"), M(summary["free_cash"])),
        (L("Taxa de poupança", "Savings rate"), "-" if rate is None else f"{format_number(rate, lang, 1)}%"),
    ]
    for label, value in kpis:
        row([(label, width * 0.6, "L"), (value, width * 0.4, "R")])

    # Categorias
    if summary["category_breakdown"]:
        section(L("Despesas por categoria", "Expenses by category"))
        total = float(summary["total_expenses"]) or 1.0
        for cat, val in summary["category_breakdown"].items():
            row([(cat, width * 0.55, "L"), (f"{format_number(val / total * 100, lang, 1)}%", width * 0.15, "R"), (M(val), width * 0.30, "R")])

    # Limites
    alerts = list(summary.get("budget_alerts", []))
    if summary.get("total_budget"):
        alerts.insert(0, summary["total_budget"])
    if alerts:
        section(L("Limites de orçamento", "Budget limits"))
        status_label = {
            "ok": L("OK", "OK"),
            "warning": L("Atenção", "Warning"),
            "exceeded": L("Estourado", "Exceeded"),
        }
        row([(L("Categoria", "Category"), width * 0.34, "L"), (L("Gasto", "Spent"), width * 0.2, "R"),
             (L("Limite", "Limit"), width * 0.2, "R"), ("%", width * 0.1, "R"), (L("Situação", "Status"), width * 0.16, "R")],
            bold=True, fill=True)
        for a in alerts:
            name = L("Teto global", "Global cap") if a["category"] == TOTAL_BUDGET_KEY else a["category"]
            row([(name, width * 0.34, "L"), (M(a["spent"]), width * 0.2, "R"), (M(a["limit"]), width * 0.2, "R"),
                 (f"{a['percentage']:.0f}%", width * 0.1, "R"), (status_label[a["status"]], width * 0.16, "R")])

    # Extrato
    section(L("Lançamentos", "Transactions"))
    labels = TYPE_LABELS["pt" if pt else "en"]
    cols = [width * 0.13, width * 0.16, width * 0.22, width * 0.29, width * 0.20]
    row([(L("Data", "Date"), cols[0], "L"), (L("Tipo", "Type"), cols[1], "L"), (L("Categoria", "Category"), cols[2], "L"),
         (L("Título", "Title"), cols[3], "L"), (L("Valor", "Amount"), cols[4], "R")], bold=True, fill=True)
    txs = _sorted(transactions)
    if not txs:
        row([(L("Nenhum lançamento no período.", "No transactions in this period."), width, "L")])
    for t in txs:
        sign = "+" if t["type"] == "income" else "-"
        row([(format_date(t["date"], lang), cols[0], "L"), (labels.get(t["type"], t["type"]), cols[1], "L"),
             (t["category"], cols[2], "L"), (t["title"], cols[3], "L"), (f"{sign} {M(t['amount'])}", cols[4], "R")])

    return bytes(pdf.output())
