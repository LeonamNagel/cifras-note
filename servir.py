"""Servidor local do Cifras Note. Uso: python3 servir.py"""
import json
import os
import re
import shutil
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORTA = 4184
ORIGENS = {f'http://{nome}:{PORTA}' for nome in ('127.0.0.1', 'localhost')}
GRAVACOES = Path(os.environ.get('CIFRAS_GRAVACOES') or Path(__file__).resolve().parent / 'gravacoes')
PUBLICO = {'index.html', 'manifest.webmanifest', 'sw.js', 'app', 'imagens', 'cifras', 'melodias', 'batidas'}
LIMITE = 200 * 1024 * 1024
# Tom, capo, oitava, favoritos e músicas importadas. O navegador pode apagar o
# que guarda, e outro endereço começa vazio. Esta cópia fica no disco.
DADOS = Path(os.environ.get('CIFRAS_DADOS') or Path(__file__).resolve().parent / 'dados')
LIMITE_DADOS = 16 * 1024 * 1024


class Servidor(ThreadingHTTPServer):
    # O padrão aceita só 5 conexões em espera. O app pede dezenas de arquivos
    # de uma vez, e as recusadas deixavam a página em branco.
    request_queue_size = 256


class Pagina(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json'}

    def end_headers(self):
        # Sem isto, o navegador mistura módulos antigos com novos após uma atualização.
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    # Só responde pelo endereço local. Outro nome apontado para cá é um site
    # tentando ler o computador. E só sai o que o app lê.
    def daqui(self):
        return f"http://{self.headers.get('Host')}" in ORIGENS

    def send_head(self):
        if not self.daqui():
            self.send_error(403)
            return None
        pedido = Path(self.translate_path(self.path)).relative_to(Path.cwd())
        if pedido.parts and pedido.parts[0] not in PUBLICO:
            self.send_error(404)
            return None
        return super().send_head()

    def responder(self, codigo):
        self.send_response(codigo)
        self.send_header('Content-Length', '0')
        self.end_headers()

    # Os ajustes vêm sempre da pasta de dados, mesmo quando ela fica em outro lugar.
    def do_GET(self):
        if self.path.split('?')[0] != '/dados/ajustes.json':
            return super().do_GET()
        if not self.daqui():
            return self.responder(403)
        try:
            corpo = (DADOS / 'ajustes.json').read_bytes()
        except FileNotFoundError:
            return self.responder(404)
        except OSError:
            return self.responder(500)
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    # Os ajustes são um arquivo só, trocado inteiro a cada envio. A versão do
    # dia anterior fica guardada, caso algo saia errado.
    def gravar_dados(self):
        if self.headers.get('Content-Type') != 'application/json':
            return self.responder(404)
        tamanho = self.headers.get('Content-Length', '')
        if not tamanho.isdecimal() or not 0 < int(tamanho) <= LIMITE_DADOS:
            return self.responder(413)
        corpo = self.rfile.read(int(tamanho))
        try:
            dados = json.loads(corpo)
            if dados.get('format') != 'cifras-note-disco-1' or not isinstance(dados.get('entries'), dict):
                return self.responder(400)
        except (ValueError, AttributeError):
            return self.responder(400)
        destino = DADOS / 'ajustes.json'
        try:
            DADOS.mkdir(parents=True, exist_ok=True)
            if destino.exists():
                copia = DADOS / f"ajustes-{time.strftime('%Y-%m-%d')}.json"
                if not copia.exists():
                    shutil.copy2(destino, copia)
            parcial = destino.with_suffix('.parcial')
            parcial.write_bytes(corpo)
            os.replace(parcial, destino)
        except OSError:
            return self.responder(500)
        self.responder(204)

    # Só o próprio app grava: os ajustes e as gravações da roda, sem sobrescrever nenhuma.
    def do_POST(self):
        self.close_connection = True
        if self.headers.get('Origin') not in ORIGENS or not self.daqui():
            return self.responder(403)
        if self.path == '/dados/ajustes.json':
            return self.gravar_dados()
        nome = re.fullmatch(r'/gravacoes/(roda-[\dT-]{10,25}(?:[a-z0-9-]{1,110})?\.json)', self.path)
        if not nome or self.headers.get('Content-Type') != 'application/json':
            return self.responder(404)
        tamanho = self.headers.get('Content-Length', '')
        if not tamanho.isdecimal() or not 0 < int(tamanho) <= LIMITE:
            return self.responder(413)
        destino = GRAVACOES / nome[1]
        parcial = destino.with_suffix('.parcial')
        try:
            GRAVACOES.mkdir(parents=True, exist_ok=True)
            falta = int(tamanho)
            with open(parcial, 'xb') as arquivo:
                while falta:
                    bloco = self.rfile.read(min(falta, 1 << 20))
                    if not bloco:
                        raise OSError('envio interrompido')
                    arquivo.write(bloco)
                    falta -= len(bloco)
            os.link(parcial, destino)
        except FileExistsError:
            return self.responder(409)
        except OSError:
            return self.responder(500)
        finally:
            parcial.unlink(missing_ok=True)
        self.responder(201)

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print(f'Cifras Note em http://127.0.0.1:{PORTA}/ (Control + C encerra)')
    try:
        Servidor(('127.0.0.1', PORTA), Pagina).serve_forever()
    except KeyboardInterrupt:
        pass
