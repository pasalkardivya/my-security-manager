
"""
SECURE SQLi lab app.
Local learning only. Listens on 127.0.0.1.

Mirrors the search in My Security Manager (GET /search?q=)
using parameterized SQL queries to prevent SQL injection.
"""

import json
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

DB_PATH = Path(__file__).resolve().parent / "lab.db"
HOST, PORT = "127.0.0.1", 8200


def init_db() -> None:
    con = sqlite3.connect(DB_PATH)

    try:
        con.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                username TEXT,
                password_hash TEXT
            );

            CREATE TABLE IF NOT EXISTS entries (
                id INTEGER PRIMARY KEY,
                user_id INTEGER,
                site_name TEXT,
                username TEXT,
                password_ciphertext BLOB
            );

            INSERT OR IGNORE INTO users VALUES
                (1, 'alice', '$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaC1hbGljZQ'),
                (2, 'bob', '$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaC1ib2I');

            INSERT OR IGNORE INTO entries VALUES
                (1, 1, 'Bank', 'alice', x'00'),
                (2, 1, 'GitHub', 'alice@example.com', x'00'),
                (3, 2, 'Email', 'bob@example.com', x'00');
            """
        )
        con.commit()
    finally:
        con.close()


def search_entries(q: str):
    con = sqlite3.connect(DB_PATH)

    try:
        # SECURE: Parameterized SQL query prevents SQL injection.
        sql = """
            SELECT id, site_name, username
            FROM entries
            WHERE user_id = ?
            AND site_name LIKE ?
        """

        cursor = con.execute(sql, (1, f"%{q}%"))
        rows = cursor.fetchall()

        return 200, {
            "query": q,
            "rows": [
                {
                    "id": row[0],
                    "site_name": row[1],
                    "username": row[2]
                }
                for row in rows
            ]
        }

    except sqlite3.Error:
        return 500, {"error": "Database operation failed"}

    finally:
        con.close()


class Handler(BaseHTTPRequestHandler):

    def do_GET(self):
        url = urlparse(self.path)

        if url.path != "/search":
            self._send(404, {"detail": "not found"})
            return

        q = parse_qs(url.query).get("q", [""])[0]

        status, body = search_entries(q)
        self._send(status, body)

    def _send(self, status, body):
        data = json.dumps(body).encode("utf-8")

        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()

        self.wfile.write(data)

    def log_message(self, fmt, *args):
        print("[lab]", fmt % args)


if __name__ == "__main__":
    init_db()

    print(
        f"Secure SQLi lab running at "
        f"http://{HOST}:{PORT}/search?q=... "
        f"(Ctrl+C to stop)"
    )

    server = ThreadingHTTPServer((HOST, PORT), Handler)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()
