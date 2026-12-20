# Plano: melodia para as músicas que faltam

Rascunho para registrar a ideia. Nada daqui está em andamento.

## Objetivo

Ter no Piano a melodia das músicas que não têm MIDI. Na última contagem eram 837 músicas no catálogo, 310 com melodia e 527 sem. A harmonia já vem da cifra, então falta só a melodia da voz.

## O que já existe

- `ferramentas/melodia-audio.mjs` e `ferramentas/ouvir.py` transformam um áudio em melodia e ajustam o tom ao da cifra.
- Em duas músicas comparadas com o MIDI, 74% e 71% das notas saíram iguais, com cerca de 25% de notas a mais.
- O uso e os testes estão em [melodia-do-audio.md](melodia-do-audio.md).

Falta a parte de antes, que é achar e trazer o áudio de cada música, e a de depois, que é conferir o resultado.

## Caminho de cada música

1. **Listar:** cruzar o catálogo com `melodias/indice.json` e gerar a fila das que faltam.
2. **Tentar MIDI primeiro:** ele continua melhor que a extração. Só vai para o áudio quem não tiver.
3. **Achar a gravação:** buscar por artista e música com o yt-dlp e guardar os primeiros resultados com título, canal, duração e endereço.
4. **Escolher:** dar nota a cada resultado pela tabela abaixo. Em caso de dúvida, deixar para escolha manual.
5. **Trazer só o áudio:** salvar em `originais/audio/` como `Artista - Música.mp3`.
6. **Extrair:** rodar `melodia-audio.mjs`, que separa a voz, lê as notas, encaixa os versos e acerta o tom.
7. **Conferir:** ouvir no Piano e marcar como boa, refazer ou descartar.
8. **Limpar:** apagar o áudio depois de aprovar. Fica só a melodia.

### Como escolher a gravação

| Sinal | Efeito |
|---|---|
| Canal do artista ou faixa oficial | Sobe |
| Versão de estúdio ou acústica | Sobe |
| Duração perto da esperada | Sobe |
| Ao vivo, com plateia cantando | Desce |
| Karaokê ou instrumental | Fora, não tem voz |
| Só voz | Fora, não dá para confirmar o tom |
| Remix, acelerada ou medley | Fora |

## O que construir

| Peça | Função |
|---|---|
| `ferramentas/fila-melodias.mjs` | Gera a lista das que faltam e guarda o estado de cada uma |
| `ferramentas/achar-audio.mjs` | Busca, dá nota aos resultados e traz o áudio escolhido |
| Tela de conferência | Toca a melodia junto com a cifra, com os botões boa, refazer e descartar |

A fila ficaria em um JSON fora do Git, para poder parar e continuar:

```json
{
  "musica": "armandinho/desenho-de-deus",
  "estado": "conferir",
  "fonte": "endereço da gravação escolhida",
  "versos": "18 de 20",
  "tentativas": 1
}
```

Estados: `falta`, `escolher`, `baixada`, `conferir`, `boa`, `recusada`.

## Etapas

1. **Piloto com 5 músicas**, escolhidas à mão e de estilos diferentes. Ouvir todas no Piano.
2. **Mais comparações com MIDI:** umas 10 músicas que já têm MIDI, para saber se os 70% se mantêm.
3. **Melhorar a extração**, começando pelas notas a mais e pelos versos que faltam.
4. **Lote de 30**, com a fila e a escolha automática da gravação. Contar quantas foram recusadas e quantas precisaram de escolha manual.
5. **O resto**, em lotes noturnos, com as mais tocadas primeiro.

Só passar para a etapa seguinte se pelo menos 4 de cada 5 melodias forem aprovadas de ouvido.

## Tempo e espaço

- Cerca de 5 minutos por música em um Mac M1 com 8 GB. As 527 dariam umas 44 horas, ou 6 noites de 8 horas.
- Um MP3 tem por volta de 5 MB. Todas juntas dariam perto de 2,6 GB, menos se o áudio for apagado após a aprovação.
- Se cada conferência levar 1 minuto, são quase 9 horas ouvindo. É a parte que mais pede atenção.

## O que pode dar errado

| Problema | Saída |
|---|---|
| Gravação de outra música | A letra não encaixa e a música é recusada |
| Tom diferente da cifra | Já é ajustado sozinho |
| Letra diferente da cifra | Tentar o próximo resultado da busca |
| Segunda voz ou coro | Preferir estúdio ou acústica |
| Rap ou trecho falado | Deixar sem melodia |
| Busca ou download para de funcionar | Atualizar o yt-dlp e continuar da fila |

## A decidir

- Ouvir todas ou só as que tiverem menos versos encaixados?
- Mostrar no Piano que a melodia veio de áudio e pode ter erros?
- Dar para corrigir uma nota errada direto no Piano?
