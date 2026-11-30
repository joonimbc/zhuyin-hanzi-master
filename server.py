#!/usr/bin/env python3
"""Lightweight PWA server + optional Gemini API proxy for Bopomofo & Hanzi Coach."""

import json
import mimetypes
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
STROKE_CACHE_DIR = ROOT_DIR / "data" / "strokes"
PORT = int(os.environ.get("PORT", "8080"))
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("image/svg+xml", ".svg")


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed_url = urllib.parse.urlparse(self.path)
        if parsed_url.path == "/api/status":
            has_server_key = bool(os.environ.get("GEMINI_API_KEY"))
            self._send_json(
                200,
                {
                    "ok": True,
                    "hasServerApiKey": has_server_key,
                    "model": GEMINI_MODEL,
                },
            )
            return

        if parsed_url.path == "/api/stroke-data":
            qs = urllib.parse.parse_qs(parsed_url.query)
            char = (qs.get("char") or [""])[0].strip()
            if not char or len(char) > 2:
                self._send_json(400, {"error": "Invalid char"})
                return

            STROKE_CACHE_DIR.mkdir(parents=True, exist_ok=True)
            codepoint = "_".join(f"{ord(c):x}" for c in char)
            cache_file = STROKE_CACHE_DIR / f"{codepoint}.json"

            if cache_file.exists():
                try:
                    cached_data = json.loads(cache_file.read_text(encoding="utf-8"))
                    self._send_json(200, cached_data)
                    return
                except Exception:
                    pass

            cdn_url = f"https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/{urllib.parse.quote(char)}.json"
            try:
                req = urllib.request.Request(cdn_url, headers={"User-Agent": "BopomofoHanziCoach/1.0"})
                with urllib.request.urlopen(req, timeout=3.5) as resp:
                    raw = resp.read().decode("utf-8")
                    parsed_json = json.loads(raw)
                    cache_file.write_text(raw, encoding="utf-8")
                    self._send_json(200, parsed_json)
                    return
            except Exception as exc:
                self._send_json(404, {"error": f"Stroke data unavailable: {exc}"})
                return

        super().do_GET()

    def do_POST(self):
        if self.path != "/api/gemini/pronunciation":
            self._send_json(404, {"error": "Not found"})
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(content_length)
        try:
            data = json.loads(raw_body.decode("utf-8"))
        except json.JSONDecodeError:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        api_key = (data.get("apiKey") or os.environ.get("GEMINI_API_KEY") or "").strip()
        if not api_key:
            self._send_json(
                400,
                {
                    "error": "GEMINI_API_KEY가 설정되지 않았습니다. 앱 우측 상단 설정(⚙️)에서 API 키를 입력하거나 환경변수로 설정해주세요."
                },
            )
            return

        gemini_payload = data.get("geminiPayload")
        if not isinstance(gemini_payload, dict):
            self._send_json(400, {"error": "Missing geminiPayload"})
            return

        model = data.get("model") or GEMINI_MODEL
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        req = urllib.request.Request(
            url,
            data=json.dumps(gemini_payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                resp_body = resp.read().decode("utf-8")
                self._send_json(200, json.loads(resp_body))
        except urllib.error.HTTPError as exc:
            err_text = exc.read().decode("utf-8", errors="replace")
            self._send_json(exc.code, {"error": f"Gemini API 오류 ({exc.code})", "details": err_text})
        except Exception as exc:
            self._send_json(502, {"error": f"네트워크 요청 실패: {exc}"})


def main():
    server = HTTPServer(("0.0.0.0", PORT), AppHandler)
    print(f"Bopomofo & Hanzi Coach PWA running at http://localhost:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
        sys.exit(0)


if __name__ == "__main__":
    main()
