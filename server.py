import os
import re
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler


class UTF8Handler(SimpleHTTPRequestHandler):
    """Servidor local de teste: UTF-8 nas páginas e suporte a Range
    (o navegador pede pedaços das músicas para continuar de onde parou,
    igual ao GitHub Pages)."""

    def guess_type(self, path):
        tipo = super().guess_type(path)

        if path.endswith(".html") or path.endswith(".htm"):
            return "text/html; charset=utf-8"

        if path.endswith(".css"):
            return "text/css; charset=utf-8"

        if path.endswith(".js"):
            return "application/javascript; charset=utf-8"

        return tipo

    def send_head(self):
        intervalo = self.headers.get("Range")
        caminho = self.translate_path(self.path)
        m = re.match(r"bytes=(\d*)-(\d*)$", intervalo or "")
        if not m or not os.path.isfile(caminho):
            return super().send_head()
        tamanho = os.path.getsize(caminho)
        ini = int(m.group(1)) if m.group(1) else max(0, tamanho - int(m.group(2) or 0))
        fim = int(m.group(2)) if m.group(1) and m.group(2) else tamanho - 1
        fim = min(fim, tamanho - 1)
        if ini >= tamanho or ini > fim:
            self.send_error(416, "Range Not Satisfiable")
            return None
        arquivo = open(caminho, "rb")
        arquivo.seek(ini)
        self._restante = fim - ini + 1
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(caminho))
        self.send_header("Content-Range", f"bytes {ini}-{fim}/{tamanho}")
        self.send_header("Content-Length", str(self._restante))
        self.end_headers()
        return arquivo

    def copyfile(self, origem, destino):
        restante = getattr(self, "_restante", None)
        if restante is None:
            return super().copyfile(origem, destino)
        self._restante = None
        while restante > 0:
            bloco = origem.read(min(64 * 1024, restante))
            if not bloco:
                break
            destino.write(bloco)
            restante -= len(bloco)

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()


server = ThreadingHTTPServer(
    ("localhost", 8000),
    UTF8Handler
)

print("Servidor rodando em http://localhost:8000")
server.serve_forever()
