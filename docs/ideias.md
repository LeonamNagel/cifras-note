# Ideias do Cifras Note

Lista do que queremos discutir antes de implementar. Cada ideia tem um estado: **ideia**, **decidida**, **em andamento** ou **feita**.

## 1. Antecipar a coluna antes do fim

**Estado:** feita, no `main` (`d967f30`). **Tamanho:** pequeno.

**Pedido:** quando a música chega às últimas linhas da segunda coluna, a próxima já deve tomar o lugar.

**Hoje**

- Duas colunas: a segunda passa para a esquerda quando a voz reconhece um dos dois últimos versos dela.
- Três colunas: a terceira só vai para o meio depois que a voz reconhece um verso dela. É o que falta.

**Proposta:** usar a mesma regra nas três colunas. Nos dois últimos versos da coluna do meio, tudo anda uma coluna. O verso atual vai para a esquerda, ainda destacado, e o próximo trecho fica no meio.

**Cuidados**

- Só mover com reconhecimento seguro, para um engano não virar a tela.
- Mover uma vez por coluna, sem ir e voltar.
- Tocar em um verso perto do fim não pode provocar dois movimentos seguidos.
- A última coluna da música continua na direita.

**Decidido:** dois versos, a mesma regra das duas colunas. Se ficar tarde na roda, testar três.

## 2. Não perder o lugar quando a tela move

**Estado:** em andamento. **Tamanho:** pequeno.

**Pedido:** depois do movimento, saber na hora onde a música está.

**Já no `main` (`8d597b4`):** versos cantados ficam apagados, o movimento mostra a direção e o verso atual pisca duas vezes.

**A testar com o grupo:** se dá para achar o verso em menos de um segundo, de longe e sem explicação.

**Se não bastar:** marcar também o próximo verso ou deixar o movimento mais lento.

## 3. Leitura de longe

**Estado:** em andamento, no `main` (`10e7801`), a testar com o grupo. **Tamanho:** médio.

**Como ficou:** tecla D ou botão Distância, em tela cheia. Letra de 52 px e 6 versos na tela do MacBook Air. Com a voz, as setas corrigem um verso por vez.

**A testar com o grupo:** tamanho da letra a 2 metros e pouco, velocidade da subida e quanto a voz erra.

**Pedido:** facilitar para quem não está perto da tela.

**Hoje:** já existem zoom da letra e Palco em tela cheia.

**Proposta:** um modo Distância, com uma coluna, letra grande, acordes quase do mesmo tamanho e contraste alto.

**Movimento, a testar:** o verso atual fica sempre na mesma altura, na parte de cima da tela, a cerca de um quarto do topo. Quando a voz reconhece o próximo verso, a letra sobe devagar até ele ocupar esse lugar. Acima ficam os últimos versos cantados, apagados. Abaixo, os próximos.

**Cuidados**

- O movimento precisa ser suave o bastante para o olho acompanhar.
- Se a voz pular versos, a tela sobe de uma vez só, sem passar por cada um.
- Se a voz não reconhecer nada, a tela fica parada.
- No começo e no fim da música, o verso pode sair dessa altura.

**Custo:** cabem menos versos, então a tela anda mais e depende mais da voz.

**Alternativa a avaliar:** abrir a mesma música no celular de cada pessoa, acompanhando a tela principal. É bem maior e exige conexão entre os aparelhos.

**Decidido:** mostrar letra e acordes, em um MacBook Air, para pessoas a pouco mais de 2 metros.

**Ponto de partida:** letra perto de 52 px, com 6 ou 7 versos na tela. É uma estimativa, a confirmar com o grupo.

## 4. Afinador de violão

**Estado:** feita, no `main` (`f868085`). **Tamanho:** médio.

**Como ficou:** abre em Mais opções > Afinador. Para uma corda muito frouxa, toque na letra dela e o alvo fica fixo.

**Falta testar:** com violão de verdade, barulho e os microfones do celular e do notebook. Até aqui, só com som simulado.

**Proposta:** abrir pelo app, ouvir uma corda e mostrar a nota, se está baixa ou alta e quando afinou.

**Decidido:** simples, só com a afinação normal de violão (E A D G B E) e de ukulele (G C E A). Não segue a afinação da música aberta.

**Cuidados**

- O som seria analisado no próprio aparelho, sem gravar nem enviar.
- Pausar o acompanhamento por voz enquanto o afinador estiver aberto.
- Testar com barulho e com o microfone do celular e do notebook.

## 5. Histórico do que a gente toca

**Estado:** feita, no `main` (`741e4f0`). **Tamanho:** médio.

**Como ficou:** abre em Mais opções > O que a gente toca. Menos de 10 segundos não entra, e o tempo para depois de 4 minutos sem uso. A sugestão mostra artistas tocados 2 vezes ou mais, com até 3 músicas no app.

**Falta testar:** a contagem de versos pela voz no uso real e se esses limites fazem sentido.

**Pedido:** saber quais músicas e artistas rolam por mais tempo, para escolher as próximas que entram no app.

**O que guardar por vez que uma música é aberta:** música, versão, artista, tom, data, tempo na tela, quantos versos diferentes foram acompanhados pela voz e até onde foi.

**Quando vale como tocada, a testar:** pelo menos 1 minuto e meio na tela, com versos acompanhados ou viradas de página. Abrir e sair logo conta como descartada. Parar de mexer por muito tempo encerra a contagem.

**O que mostrar**

- Músicas e artistas mais tocados, por número de vezes e por tempo.
- Músicas que costumam ser abandonadas cedo.
- Músicas do acervo que ainda não foram tocadas.
- Sugestões: artistas muito tocados com poucas músicas no app.

**Cuidados**

- Fica só neste navegador, sem áudio, sem texto reconhecido e sem envio.
- Ter botão para apagar e para desligar.
- Entrar no backup, porque limpar os dados do navegador apaga o histórico.
- Cada aparelho tem o seu. Não soma com o de outro.
- Sem microfone, o app sabe o tempo e as viradas, mas não se alguém cantou.

## 6. Capo fácil

**Estado:** em andamento, pronto e a testar com violão e capo de verdade. **Tamanho:** médio.

**Como ficou:** abre em Tom > Capo fácil e vale para todas as músicas. Sugere da 1ª à 5ª casa, só quando tira pestanas. Um capo escolhido à mão vale só para aquela música.

**Pedido:** tocar no tom bom para a voz sem cair em acordes difíceis. Um botão liga o capo sugerido, e a cifra passa a mostrar os acordes básicos. O objetivo é se divertir tocando com a galera, não virar profissional.

**Hoje:** em Tom, o app já compara as casas e sugere capo, uma música por vez e sem mudar o som.

**Proposta**

- Um botão "Capo fácil" que, ligado, vale para todas as músicas.
- Em cada música, o app escolhe a casa que deixa os acordes mais simples e avisa, por exemplo: "Capo na 1ª casa".
- Os acordes aparecem com o nome do desenho que a mão faz a partir do capo. Num tom de Ré bemol com capo na 1ª casa, a tela mostra C, não C#.
- O tom real fica só como informação pequena.
- Ao mudar o tom para caber na voz, o app recalcula o capo.
- Se os acordes já forem fáceis, não sugere capo.

**Cuidados**

- O capo só sobe o som. A escolha da casa precisa manter o tom que a pessoa canta.
- Com outro violão sem capo na roda, deixar claro que os nomes dos acordes não são os mesmos.
- Desligar o botão volta ao capo e aos acordes de antes.
- Se faltar o desenho de algum acorde, não sugerir.

**Decidido:** até a 5ª casa. Com as formas de C, A, G, E e D, já dá para chegar a qualquer tom.

## 7. Piano com a melodia

**Estado:** em teste com 6 músicas. **Tamanho:** grande, por causa das melodias.

**Pedido:** ouvir a melodia num pianinho para acertar as notas ao mudar o tom.

**Como ficou:** o botão Piano toca o verso no tom escolhido e acende as teclas. Dá para ouvir só a melodia, só a harmonia ou as duas. A melodia vem de karaokê em MIDI com letra sincronizada, ligada aos versos da cifra e conferida com os acordes.

**Falta**

- Tocar sem parar: ao escolher um verso, o piano segue a música dali em diante, até a pessoa pausar. Hoje ele toca um verso e para, e passar de um em um é ruim. A tela acompanha o verso que está tocando, e Tocar depois da pausa continua de onde parou. É preciso guardar também a pausa entre os versos, que existe no MIDI. Fazer isto antes de baixar mais músicas, para não montar tudo duas vezes.
- Depois, procurar a melodia de todas as músicas do app, com uma lista do que entrou, do que ficou duvidoso e do que faltou.
- Muitos karaokês trazem a melodia sem a letra. Ligar essas notas aos versos exige outro método.
- Para as músicas sem karaokê, extrair a voz da gravação.

## Ordem sugerida

1. Testar com o grupo a antecipação da coluna, o destaque e o modo Distância.
2. Ajustar o que o teste mostrar.
