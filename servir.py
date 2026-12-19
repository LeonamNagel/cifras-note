"""Servidor local do Cifras Note. Uso: python3 servir.py"""
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Servidor(ThreadingHTTPServer):
    # O padrão aceita só 5 conexões em espera. O app pede dezenas de arquivos
    # de uma vez, e as recusadas deixavam a página em branco.
    request_queue_size = 256


class Pagina(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json'}

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print('Cifras Note em http://127.0.0.1:4184/ (Control + C encerra)')
    try:
        Servidor(('127.0.0.1', 4184), Pagina).serve_forever()
    except KeyboardInterrupt:
        pass
