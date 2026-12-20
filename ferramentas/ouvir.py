# Separa a voz de uma música, lê a altura da voz, as palavras e a harmonia.
# Grava tudo em um JSON, que melodia-audio.mjs transforma em versos.
# Uso: python ouvir.py arquivo.mp3 saida.json lingua
import json, subprocess, sys, tempfile
from pathlib import Path
import librosa
import numpy as np
import torch
import torchcrepe
from faster_whisper import WhisperModel

audio, output, language = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
device = 'mps' if torch.backends.mps.is_available() else 'cpu'
# As faixas separadas passam de 70 MB por música. Elas somem no final.
work = tempfile.TemporaryDirectory()
subprocess.run([sys.executable, '-m', 'demucs', '--two-stems', 'vocals', '-n', 'htdemucs',
                '-d', device, '-o', work.name, str(audio)], check=True, stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
stems = Path(work.name) / 'htdemucs' / audio.stem

rate, hop = 16000, 160
voice = librosa.load(stems / 'vocals.wav', sr=rate, mono=True)[0]
pitch, sure = torchcrepe.predict(torch.tensor(voice)[None], rate, hop, 65, 1000, 'full',
                                 decoder=torchcrepe.decode.viterbi, return_periodicity=True,
                                 batch_size=256, device=device)
size = pitch.shape[1]
loud = librosa.feature.rms(y=voice, frame_length=512, hop_length=hop)[0][:size]

model = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
segments, _ = model.transcribe(voice, language=language, word_timestamps=True, vad_filter=True,
                               condition_on_previous_text=False, beam_size=5)
words = [[w.word, round(w.start, 2), round(w.end, 2)] for s in segments for w in s.words]

# Dez quadros por segundo bastam para saber que acorde soa.
band, band_rate = librosa.load(stems / 'no_vocals.wav', sr=22050, mono=True)
tuning = librosa.estimate_tuning(y=band, sr=band_rate)
def chroma(low, octaves):
    table = librosa.feature.chroma_cqt(y=band, sr=band_rate, hop_length=2048, tuning=tuning,
                                       fmin=librosa.note_to_hz(low), n_octaves=octaves)
    return [[round(float(v), 2) for v in column] for column in table.T]

output.write_text(json.dumps({
    'passo': hop / rate, 'altura': [round(float(v), 2) for v in pitch[0].cpu()],
    'certeza': [round(float(v), 2) for v in sure[0].cpu()], 'volume': [round(float(v), 5) for v in loud],
    'palavras': words, 'passoHarmonia': 2048 / band_rate,
    'harmonia': chroma('C3', 4), 'baixo': chroma('C1', 2)}, ensure_ascii=False))
work.cleanup()
