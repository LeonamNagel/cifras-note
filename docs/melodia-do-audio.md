# Melodia a partir do áudio

Para as músicas sem MIDI. A harmonia continua sendo a da cifra: do áudio sai só a melodia da voz.

## Como usar

1. Coloque os arquivos em `originais/audio/`, com artista e música no nome, como `Armandinho - Desenho de Deus.mp3`.
2. Rode `node ferramentas/melodia-audio.mjs`.

Cada música leva cerca de cinco minutos em um Mac M1 com 8 GB. O resultado vai para `melodias/`. Quem já tem melodia de MIDI não é alterado. O áudio e as melodias não vão para o Git.

Use arquivos seus ou que você tenha permissão para usar.

## Como funciona

1. `ouvir.py` separa a voz com o Demucs, lê a altura com o torchcrepe e as palavras com o Whisper.
2. `melodia-audio.mjs` transforma a altura em notas e põe cada verso da cifra no lugar.
3. O som dos instrumentos é comparado com os acordes da cifra nos doze tons. A melodia é trazida para o tom da cifra.
4. Se faltarem versos ou o tom ficar duvidoso, a música fica de fora.

## Teste com músicas que têm MIDI

| Gravação | Versos achados | Notas iguais às do MIDI | Notas a mais |
|---|---|---|---|
| Stand By Me, estúdio | 15 de 21 | 74% | 26% |
| Esperando na Janela, ao vivo | 15 de 15 | 71% | 24% |

O tom saiu certo nas duas, e também com a gravação deslocada para outros cinco tons. Nenhuma de 83 cifras de outras músicas foi aceita para esses áudios. Para repetir: `node ferramentas/melodia-audio.mjs --conferir artista/musica`.

Uma gravação só com voz foi recusada, porque não há instrumento para confirmar o tom.

## Instalação

```bash
python3.12 -m venv ~/.cache/cifras-audio/venv
```

```bash
~/.cache/cifras-audio/venv/bin/pip install demucs torchcrepe faster-whisper librosa
```

Outro Python pode ser indicado em `CIFRAS_PYTHON`. É preciso ter o `ffmpeg`.
