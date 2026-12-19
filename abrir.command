#!/bin/zsh
# Dois cliques: liga o servidor, se estiver parado, e abre o app no Chrome.
cd "${0:A:h}"
url=http://127.0.0.1:4184/
if curl -s -o /dev/null --max-time 2 $url; then
  open -a "Google Chrome" $url
  exit
fi
(sleep 1; open -a "Google Chrome" $url) &
exec python3 servir.py
