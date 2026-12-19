# Acompanhamento de canto

O leitor prepara as colunas antes de escutar. Só um evento de fala ou um comando manual movimenta a cifra. O tempo sozinho nunca vira uma página. A execução normal continua com Shift, toque no verso, setas, espaço e pedal. Com voz, voltar uma vez reinicia a tela e duas vezes rapidamente recua. A escuta continua habilitada ao trocar de música. O app encerra o reconhecedor anterior e inicia outro para isolar respostas atrasadas.

## Padrão do leitor · versão A

O teste com voz e violão favoreceu a versão A. O leitor voltou a usar o comparador `createMatcher` e as decisões de virada de `c11a17a`. Em trechos ambíguos, aguarda mais palavras ou o resultado final. Na última coluna de uma tela dupla, pode virar em um dos dois últimos versos. Na tela simples, vira ao reconhecer o último. Em três colunas, centraliza o verso quando possível e, em um dos dois últimos versos do meio, já traz o próximo trecho.

A voz segue a partir do verso atual. Para voltar, toque na letra ou use a seta esquerda. O leitor dá preferência ao próximo refrão idêntico e aceita que a transcrição omita uma repetição curta do fim da linha anterior. Se já estiver acompanhando e detectar um salto de mais de cinco versos, espera a continuação para evitar que uma voz isolada leve a música direto ao final.

A integração preserva o destaque ao redimensionar, ignora resultados de uma escuta anterior e descarta a parcial que estava pendente antes de um clique. Reenvios idênticos de um resultado final em menos de 400 ms não contam como outra frase.

## Modelo experimental de contexto

O histórico abaixo descreve o modelo experimental e os testes realizados quando ele era o padrão. A comparação sintética serve para investigar casos controlados. O ensaio com voz e violão guiou a escolha do modelo de uso diário.

1. `voice.js` percorre todas as colunas e registra a posição de cada verso em todas as janelas. O identificador combina a seção e a linha dentro dela. Cada escuta tem uma geração e cada resultado tem um índice. O navegador pode [reescrever ou remover resultados parciais](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognitionEvent/results). Correções manuais invalidam o segmento pendente. Uma entrega com vários resultados produz uma única atualização visual.
2. `match.js` indexa a frequência por verso e região, pares de palavras e ocorrências idênticas. Um alinhamento ponderado tolera contrações, fonética aproximada, palavras emendadas, incompletas e inversões. Mantém até cinco hipóteses. O alinhamento contínuo anterior ainda ajuda em versos curtos na progressão local. As pontuações ordenam candidatos, sem representar probabilidades calibradas.
3. `follower.js` separa destaque, posição confirmada e movimento. Usa o segmento atual, até 14 palavras recentes no alinhamento contínuo, caminhos de até 8,5 segundos e os oito últimos versos confirmados. Compara hipóteses vizinhas, repetições e possíveis saltos. Uma sequência coerente em outra região pode recuperar a posição. Uma frase distante isolada tende a ficar em espera. Um resultado fraco pode destacar um verso visível sem virar a página. A continuidade posterior verifica a última virada.
4. Em três colunas o canto fica no meio quando há contexto antes e depois. Em duas, o leitor estima o trecho restante pelo número de palavras, velocidade, mudanças de acordes e limites de seção. A janela de 1 a 3 segundos é heurística. O intervalo entre parcial e final é uma aproximação da demora do reconhecimento, sem acesso ao instante acústico da fala. Em uma coluna, uma linha longa precisa alcançar pelo menos 60% antes de ir para o rodapé. Durante a virada, a frase permanece disponível. Sem estimativa de andamento, o leitor usa poucas palavras finais como referência.
5. `app.js` cancela animações pendentes e reaproveita as colunas já medidas. A transição dura 160 ms e respeita movimento reduzido. O toque numa linha define a nova referência mesmo que o reconhecimento prefira outra repetição.

## Reproduzir

Na raiz do projeto com Node recente, Chrome e Playwright instalados, rode

```sh
node --test testes/*.test.mjs
node testes/check-voice.cjs
node ferramentas/voice-lab.mjs --model=app
node ferramentas/voice-lab.mjs --seed=731
node ferramentas/voice-lab.mjs --seed=1907 --split=test
node ferramentas/voice-lab.mjs --model=new --file=desenho-de-deus --case=skip --trace
```

O laboratório usa os TXT locais e escreve JSON por modelo na saída padrão. A opção de rastreamento envia índices, tempo, janela e motivo para stderr, sem imprimir a letra. A comparação requer o commit `c11a17a` no Git. Use `--model=app` para avaliar o código do leitor instalado e `--model=new` para avaliar o modelo de contexto sem o histórico. A opção `--baseline` no teste de navegador reproduz falhas conhecidas da versão anterior. O Chrome usa textos sintéticos e um reconhecedor simulado em perfil isolado.

Para explorar outra transcrição, os exemplos em `follower.test.mjs` usam `createFollower(rows, view)`. Passe a `feed` um objeto com `at` em ms crescentes, `text`, `final`, `confidence` e `id`. Mantenha o mesmo ID enquanto revisar a frase e mude-o para cada segmento novo. Use `seek`, `pause` e `reflow` para intervenções, interrupções e alterações de tela. Cada música começa com outra instância.

## Medição em 14/12/2026

Simulação textual com 104 músicas e 152 arranjos, 21 cenários por arquivo. A divisão pelo identificador da música mantém suas versões juntas. Foram 121 arranjos para desenvolvimento e 31 reservados para avaliação. Com a semente 731 foram 3.192 cenários, 59.678 eventos e cerca de 30 horas no relógio simulado. Cada cenário exercita um trecho. Não são 30 horas de canto gravado.

O simulador usa colunas de 4 a 7 versos, ajustadas à música. A geometria real é testada separadamente no Chrome. Em uma coluna a janela vai de 500 ms antes da última frase ao início da página seguinte. Em duas começa 500 ms antes da penúltima e termina na entrada seguinte. Em três é de ±500 ms na entrada da coluna direita. A referência é o tempo programado da frase, mesmo se a entrega atrasar. Uma virada útil alcança a janela visual correta dentro desse intervalo. A posição exata do verso é medida à parte.

A precisão divide viradas úteis pelos movimentos avaliados, inclusive falsos, prematuros e atrasados. A cobertura no prazo divide viradas úteis pelas necessárias. Uma janela que termina depois do fim da amostra é excluída se a antecipação estiver dentro dela. Saltos e repetições deliberados são medidos pela recuperação. Um movimento em resposta a uma interferência conta como falso. As intervenções manuais são programadas e não estimam a frequência de correções por uma pessoa.

| Avaliação reservada, 1.000 viradas necessárias | Anterior | Menos travas | Atual |
|---|---:|---:|---:|
| No prazo | 951 | 958 | 957 |
| Falsas | 102 | 5 | 0 |
| Prematuras | 0 | 0 | 0 |
| Atrasadas | 45 | 42 | 42 |
| Ausentes | 4 | 0 | 1 |
| Precisão | 86,61% | 95,32% | 95,80% |
| Cobertura no prazo | 95,10% | 95,80% | 95,70% |
| Erro médio em versos | 0,235 | 0,114 | 0,108 |
| Recuperações bem-sucedidas | 72,90% | 87,74% | 90,97% |
| Tempo médio quando recuperou | 368 ms | 781 ms | 957 ms |

A variante `single` relaxa as confirmações de salto, controle manual e intervalo entre movimentos. Na segunda semente, 1907, os mesmos 31 arranjos tiveram 990 de 1.015 viradas no prazo, 24 atrasadas, uma ausente e zero falsas com a política atual. As metas gerais de 99% de precisão e 98% de cobertura seguem abertas.

No conjunto inteiro, incluindo desenvolvimento, a versão anterior fez 4.766 de 5.017 viradas no prazo e a atual fez 4.735. O custo da cautela foi de 31 viradas úteis. As falsas passaram de 450 para uma (15,0 para 0,033 por hora simulada). Movimentos por duplicação caíram de 31 para zero, por eventos obsoletos de 7 para zero e saltos errados entre refrões de 49 para 3. Nenhum silêncio produziu avanço. As 152 intervenções programadas representam 5,07 por hora simulada.

| Cenário, todas as cifras | Anterior | Atual |
|---|---:|---:|
| Texto limpo, no prazo | 99,37% | 98,74% |
| Inserção e troca ou perda de palavra | 90,97% | 94,12% |
| Metade inicial das palavras omitida | 97,67% | 95,97% |
| Interjeições e parciais | 99,57% | 98,08% |
| Entrega 1,4 s atrasada | 60,50% | 60,08% |
| Retomada de repetição espontânea | 17,11% | 80,92% |
| Recuperação de salto de seção | 55,26% | 69,08% |

A demora de entrega foi responsável por 189 dos 255 atrasos. Um timer que inventasse andamento no silêncio seria arriscado. Quando dois refrões são literalmente iguais, às vezes só uma palavra posterior ou o toque resolve a ambiguidade.

Na execução de referência em Node, a linha de base consumiu 3,12 s de CPU e a versão atual 6,76 s. O pico de memória residente cumulativo do processo chegou a 204 MiB, incluindo dados, simulação e as três variantes. O retorno do detector em viradas úteis levou em média 0,106 ms. Esses números não medem consumo do microfone. O teste Playwright observou o primeiro quadro entre 2,3 e 11,3 ms após a entrega simulada, em seis transições. A captura e a transcrição ficam fora desse tempo.

## Diagnóstico e teste acústico

Para observar uma roda real, use o botão de gravar na barra de seções do leitor. O arquivo `roda-….json` reúne o som do microfone, as hipóteses do reconhecedor, a posição confirmada, as viradas e os toques de correção, todos na mesma linha do tempo. A aplicação só grava depois desse toque, não envia o arquivo e não guarda cópia no navegador.

Para um ensaio real, escolha as mesmas passagens em cada condição. Anote separadamente início esperado da virada, virada observada, intervenção manual, repetição e recuperação. Compare fala, canto, canto com violão e coro com interrupções. Inclua uma pausa de 15 segundos, uma antecipação do refrão e um retorno manual durante uma parcial. Repita no modo local quando instalado. Não misture essas medidas com as simulações. O teste pessoal foi qualitativo, sem medição acústica.

O modo normal usa a entrada do próprio navegador, que pode enviar áudio para transcrição. A preferência [processLocally](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally) exige suporte e pacote pt-BR. A [API de fala](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API) também prevê sugestões de vocabulário, mas favorecer refrões antes da hora pode tornar falsas coincidências mais prováveis. A aplicação usa o vocabulário depois da transcrição.

Um teste de supressão de ruído precisaria provar que a [faixa de áudio fornecida a start](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/start) chega efetivamente ao reconhecedor e comparar as mesmas vogais sustentadas com e sem filtro. Não foi adicionada uma segunda captura. Detecção de atividade e volume sozinhos não identificam quem conduz o canto. Separação de fontes, detecção acústica de palavras e alinhamento direto com a letra exigiriam áudio de referência e avaliação de custo e precisão. Uma alternativa seria avaliar [Whisper em WebGPU ou WASM](https://huggingface.co/docs/transformers.js/en/guides/webgpu) em aparelho real, medindo download, bateria e atraso das parciais. Não houve instalação de modelos nem dependências novas.
