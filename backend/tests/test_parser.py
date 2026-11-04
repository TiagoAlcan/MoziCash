from datetime import date

import pytest

from backend.app.parser import extract_amount, extract_date, parse_text, to_decimal

TODAY = date(2026, 11, 4)  # quarta-feira


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Gastei 45 reais no almoço hoje", "45.00"),
        ("Comprei remédio na farmácia por 78,90 ontem", "78.90"),
        ("Paguei R$ 1.250,90 de aluguel", "1250.90"),
        ("dia 15 gastei 40 no uber", "40.00"),
        ("gastei 32 e 50 no lanche", "32.50"),
        ("32 reais e 5 centavos de café", "32.05"),
        ("abasteci 38 litros por 210 reais", "210.00"),
        ("uber de 10/11 custou 27,5", "27.50"),
        ("spent $12.99 on lunch", "12.99"),
    ],
)
def test_extract_amount(text, expected):
    assert str(extract_amount(text)) == expected


def test_amount_missing_is_not_invented():
    assert extract_amount("almocei no shopping") is None
    result = parse_text("almocei no shopping", TODAY)
    assert result.amount is None
    assert "amount" in result.missing


def test_to_decimal_formats():
    assert str(to_decimal("1.250")) == "1250.00"
    assert str(to_decimal("45.5")) == "45.50"
    assert to_decimal("0") is None


@pytest.mark.parametrize(
    "text, expected",
    [
        ("gastei 10 hoje", date(2026, 11, 4)),
        ("gastei 10 ontem", date(2026, 11, 3)),
        ("gastei 10 anteontem", date(2026, 11, 2)),
        ("paguei o aluguel dia 10", date(2026, 11, 10)),
        ("conta do dia 31", date(2026, 11, 30)),
        ("jantar 05/10", date(2026, 10, 5)),
        ("cinema na sexta-feira", date(2026, 10, 30)),
        ("compra sem data", date(2026, 11, 4)),
    ],
)
def test_extract_date(text, expected):
    assert extract_date(text, TODAY) == expected


@pytest.mark.parametrize(
    "text, tx_type, category",
    [
        ("Gastei 45 reais no almoço hoje", "variable", "Alimentação"),
        ("Comprei remédio na farmácia por 78 ontem", "variable", "Farmácia & saúde"),
        ("Paguei o aluguel de 2000 reais", "fixed", "Moradia"),
        ("Recebi 1500 de um freela", "income", "Freelance"),
        ("caiu o salário de 6000", "income", "Salário"),
        ("Gastei 55 reais de Uber para o aeroporto", "variable", "Transporte & combustível"),
        ("assinatura da netflix 55,90", "fixed", "Assinaturas"),
        ("comprei um produto barato por 20", "variable", "Outros"),
        ("feira de sexta-feira 80 reais", "variable", "Supermercado"),
    ],
)
def test_classification(text, tx_type, category):
    result = parse_text(text, TODAY)
    assert result.type == tx_type
    assert result.category == category


def test_description_keeps_original_sentence():
    text = "Gastei 45 reais no almoço hoje"
    result = parse_text(text, TODAY)
    assert result.description == text
    assert result.title == "Almoço"
