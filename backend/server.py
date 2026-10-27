#!/usr/bin/env python3
"""
MoziCash - Python Backend Service
Gerencia a persistência em SQLite, regras de negócios financeiras,
cálculos de saldos, limites orçamentários e exportação.
"""

import sys
import os
import json
import sqlite3
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mozicash.db")

def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            date TEXT NOT NULL,
            description TEXT,
            amount REAL NOT NULL,
            category TEXT NOT NULL,
            type TEXT NOT NULL CHECK(type IN ('income', 'fixed', 'variable')),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS budgets (
            category TEXT PRIMARY KEY,
            limit_amount REAL NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    """)
    conn.commit()
    conn.close()

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

class MoziCashHandler(BaseHTTPRequestHandler):
    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send_json(self, status_code, data):
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path == "/health" or path == "/api/health":
            self._send_json(200, {
                "status": "online",
                "service": "MoziCash Python Backend",
                "version": "1.0.0",
                "engine": "Python 3 + SQLite",
                "database": DB_PATH
            })
            return

        conn = get_db()
        cursor = conn.cursor()

        try:
            if path == "/api/transactions":
                type_filter = query.get("type", [None])[0]
                month_filter = query.get("month", [None])[0] # Format YYYY-MM

                sql = "SELECT * FROM transactions WHERE 1=1"
                params = []

                if type_filter:
                    sql += " AND type = ?"
                    params.append(type_filter)
                if month_filter:
                    sql += " AND date LIKE ?"
                    params.append(f"{month_filter}%")

                sql += " ORDER BY date DESC, created_at DESC"
                cursor.execute(sql, params)
                rows = cursor.fetchall()

                transactions = [dict(row) for row in rows]
                self._send_json(200, transactions)

            elif path == "/api/budgets":
                cursor.execute("SELECT category, limit_amount, updated_at FROM budgets ORDER BY category ASC")
                rows = cursor.fetchall()
                budgets = {row["category"]: row["limit_amount"] for row in rows}
                self._send_json(200, budgets)

            elif path == "/api/summary":
                month_filter = query.get("month", [None])[0]
                sql = "SELECT * FROM transactions"
                params = []
                if month_filter:
                    sql += " WHERE date LIKE ?"
                    params.append(f"{month_filter}%")

                cursor.execute(sql, params)
                transactions = [dict(row) for row in cursor.fetchall()]

                total_income = sum(t["amount"] for t in transactions if t["type"] == "income")
                total_fixed = sum(t["amount"] for t in transactions if t["type"] == "fixed")
                total_variable = sum(t["amount"] for t in transactions if t["type"] == "variable")
                total_expenses = total_fixed + total_variable
                net_balance = total_income - total_expenses

                category_breakdown = {}
                for t in transactions:
                    if t["type"] in ("fixed", "variable"):
                        cat = t["category"]
                        category_breakdown[cat] = category_breakdown.get(cat, 0.0) + t["amount"]

                cursor.execute("SELECT category, limit_amount FROM budgets")
                budget_rows = cursor.fetchall()
                budget_map = {b["category"]: b["limit_amount"] for b in budget_rows}

                budget_alerts = []
                for cat, spent in category_breakdown.items():
                    limit = budget_map.get(cat)
                    if limit and limit > 0:
                        pct = (spent / limit) * 100
                        budget_alerts.append({
                            "category": cat,
                            "spent": spent,
                            "limit": limit,
                            "percentage": round(pct, 1),
                            "exceeded": spent > limit,
                            "remaining": max(0.0, limit - spent)
                        })

                savings_rate = 0.0
                if total_income > 0:
                    savings_rate = round(max(0.0, (net_balance / total_income) * 100), 1)

                self._send_json(200, {
                    "total_income": total_income,
                    "total_fixed": total_fixed,
                    "total_variable": total_variable,
                    "total_expenses": total_expenses,
                    "net_balance": net_balance,
                    "savings_rate": savings_rate,
                    "transaction_count": len(transactions),
                    "category_breakdown": category_breakdown,
                    "budget_alerts": budget_alerts
                })

            else:
                self._send_json(404, {"error": "Endpoint não encontrado"})
        finally:
            conn.close()

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length).decode("utf-8")
        data = {}
        if body:
            try:
                data = json.loads(body)
            except Exception:
                self._send_json(400, {"error": "JSON inválido"})
                return

        conn = get_db()
        cursor = conn.cursor()

        try:
            if path == "/api/transactions":
                title = data.get("title", "").strip()
                date = data.get("date", "").strip()
                description = data.get("description", "").strip()
                amount = float(data.get("amount", 0))
                category = data.get("category", "").strip()
                t_type = data.get("type", "variable").strip()

                if not title or not date or amount <= 0 or not category or t_type not in ('income', 'fixed', 'variable'):
                    self._send_json(400, {
                        "error": "Campos obrigatórios inválidos. Requer título, data, valor positivo, categoria e tipo (income, fixed, variable)."
                    })
                    return

                tx_id = data.get("id") or f"tx_{int(datetime.now().timestamp() * 1000)}"
                now_str = datetime.now().isoformat()

                cursor.execute("""
                    INSERT OR REPLACE INTO transactions (id, title, date, description, amount, category, type, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (tx_id, title, date, description, amount, category, t_type, now_str, now_str))
                conn.commit()

                cursor.execute("SELECT * FROM transactions WHERE id = ?", (tx_id,))
                row = cursor.fetchone()
                self._send_json(201, dict(row))

            elif path == "/api/budgets":
                category = data.get("category", "").strip()
                limit_amount = float(data.get("limit_amount", 0))

                if not category:
                    self._send_json(400, {"error": "Categoria é obrigatória"})
                    return

                now_str = datetime.now().isoformat()
                cursor.execute("""
                    INSERT INTO budgets (category, limit_amount, updated_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(category) DO UPDATE SET limit_amount = excluded.limit_amount, updated_at = excluded.updated_at
                """, (category, limit_amount, now_str))
                conn.commit()
                self._send_json(200, {"success": True, "category": category, "limit_amount": limit_amount})

            elif path == "/api/seed":
                # Clear and insert default demo data if requested
                cursor.execute("DELETE FROM transactions")
                cursor.execute("DELETE FROM budgets")

                sample_transactions = [
                    # Receita
                    ("tx_1", "Salário Mensal CLT", "2026-10-05", "Remuneração mensal líquida", 6500.00, "Salário", "income"),
                    ("tx_2", "Projeto Freelance Consultoria", "2026-10-18", "Assessoria contábil e financeira", 1800.00, "Freelance", "income"),
                    # Gastos Fixos
                    ("tx_3", "Aluguel & Condomínio", "2026-10-10", "Pagamento de habitação mensal", 2200.00, "Moradia", "fixed"),
                    ("tx_4", "Plano de Saúde Familiar", "2026-10-12", "Mensalidade convênio médico", 650.00, "Saúde", "fixed"),
                    ("tx_5", "Internet Fibra + Celular", "2026-10-15", "Pacote telecomunicações", 180.00, "Contas", "fixed"),
                    ("tx_6", "Assinaturas de Streaming", "2026-10-08", "Netflix, Spotify e Nuvem", 95.00, "Assinaturas", "fixed"),
                    # Gastos Variáveis
                    ("tx_7", "Supermercado Mensal", "2026-10-09", "Compras de mantimentos para o mês", 840.50, "Alimentação", "variable"),
                    ("tx_8", "Restaurante Executivo Almoço", "2026-10-16", "Almoço de negócios no centro", 74.00, "Alimentação", "variable"),
                    ("tx_9", "Combustível Posto Ipiranga", "2026-10-14", "Abastecimento do veículo 38L", 210.00, "Transporte", "variable"),
                    ("tx_10", "Farmácia Droga Raia", "2026-10-20", "Vitaminas e medicamentos de rotina", 85.00, "Saúde", "variable"),
                    ("tx_11", "Cinema e Jantar Final de Semana", "2026-10-24", "Passeio cultural", 160.00, "Lazer", "variable"),
                    ("tx_12", "Livro de Economia e Finanças", "2026-10-22", "Livro didático sobre investimentos", 68.00, "Educação", "variable")
                ]

                now_str = datetime.now().isoformat()
                for tx in sample_transactions:
                    cursor.execute("""
                        INSERT INTO transactions (id, title, date, description, amount, category, type, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, (tx[0], tx[1], tx[2], tx[3], tx[4], tx[5], tx[6], now_str, now_str))

                sample_budgets = [
                    ("Alimentação", 1200.00),
                    ("Transporte", 450.00),
                    ("Lazer", 400.00),
                    ("Saúde", 300.00),
                    ("Educação", 250.00),
                ]
                for cat, lim in sample_budgets:
                    cursor.execute("""
                        INSERT INTO budgets (category, limit_amount, updated_at)
                        VALUES (?, ?, ?)
                    """, (cat, lim, now_str))

                conn.commit()
                self._send_json(200, {"success": True, "message": "Dados de demonstração populados no SQLite com sucesso"})

            else:
                self._send_json(404, {"error": "Endpoint não encontrado"})
        finally:
            conn.close()

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path.startswith("/api/transactions/"):
            tx_id = path.split("/api/transactions/")[1].strip()
            conn = get_db()
            cursor = conn.cursor()
            try:
                cursor.execute("DELETE FROM transactions WHERE id = ?", (tx_id,))
                conn.commit()
                self._send_json(200, {"success": True, "deleted_id": tx_id})
            finally:
                conn.close()
        elif path.startswith("/api/budgets/"):
            category = path.split("/api/budgets/")[1].strip()
            conn = get_db()
            cursor = conn.cursor()
            try:
                cursor.execute("DELETE FROM budgets WHERE category = ?", (category,))
                conn.commit()
                self._send_json(200, {"success": True, "deleted_category": category})
            finally:
                conn.close()
        else:
            self._send_json(404, {"error": "Endpoint não encontrado"})

def run_server(port=8001):
    init_db()
    server_address = ("127.0.0.1", port)
    httpd = HTTPServer(server_address, MoziCashHandler)
    print(f"[MoziCash Python Backend] Executando em http://127.0.0.1:{port} com SQLite em {DB_PATH}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()

if __name__ == "__main__":
    port = 8001
    if len(sys.argv) > 2 and sys.argv[1] == "--port":
        port = int(sys.argv[2])
    elif len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])
    run_server(port)
