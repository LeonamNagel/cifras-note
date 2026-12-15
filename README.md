# Cifras Note

Abra [o leitor local](http://127.0.0.1:4183/). Se o servidor estiver parado, execute na pasta do projeto

```sh
python3 -m http.server 4183 --bind 127.0.0.1
```

O app usa HTML, CSS e módulos JS. Os TXT ficam fora do Git. Sem eles, a instalação abre os guias com trechos e aceita importações por texto ou arquivo. O endereço local vale apenas no próprio aparelho.

## Da primeira música à última

- Pressione **/** e procure uma música. **Enter** abre, **Shift + Enter** coloca na fila. Marque a estrela para recuperar a música depois.
- Clique em **Principal** para consultar a fonte ou escolher outro arranjo. **Tom** muda semitons e capotraste por versão. A forma é a posição na mão. O tom real é o resultado que se ouve. Confira avisos de afinação diferente.
- Passe o mouse ou toque no acorde. Compare as posições, veja a pestana, o baixo e os dedos e marque para estudar. A estimativa de facilidade considera as posições sugeridas. A convenção aqui usa 9 como nona adicionada e 7(9) com a sétima. Confira notações ambíguas com a fonte.
- **S** abre o mapa. **F** entra no Palco e a seta no topo revela os controles. Tela cheia e bloqueio da suspensão dependem do aparelho. Use Espaço, setas, Page Up/Down, pedais que enviem essas teclas, toque lateral ou deslize horizontal.
- **E** abre Ensaio. Isole um trecho para que o avanço ao final volte ao início dele. Toque no valor de bpm no ritmo desejado e ligue o metrônomo. As notas e os pontos difíceis pertencem à seção e à versão.
- **Luau** permite montar, salvar e reordenar a fila. **N** toca a próxima. A mistura considera posições, tom, trocas, artistas, histórico e preferências. Para os climas temáticos use **Marcar clima e estilo** nas músicas que você conhece. O app usa sua classificação de energia.
- Em **…** exporte todos os dados pessoais ou apenas os repertórios e a fila. Para ambos use **Restaurar backup**. Conflitos favorecem os dados locais. O arquivo reduzido só referencia as músicas, portanto o destino precisa ter o mesmo catálogo. Guarde o backup completo com cuidado, pois inclui textos importados e anotações.

## Antes de sair de casa

Abra no dispositivo que vai usar, por HTTPS ou em localhost. Espere **Disponível offline** em **…**, confira o total e teste recarregar sem rede. Instale pelo menu do navegador ou adicione à tela inicial quando disponível. Confirme o preparo também dentro do app instalado. Dados e cache pertencem ao navegador e ao endereço usados. Limpar os dados do site pode apagar ambos. Os TXT do projeto precisam de cópia própria.

A voz é opcional. Em **… → Configurar voz**, escolha processamento exclusivamente local se o navegador oferecer o pacote português. A instalação exige uma ação sua e pode precisar de internet. Com essa preferência ativa, uma falha local encerra a escuta sem migrar para transcrição remota. O leitor e os controles manuais seguem disponíveis.

## Decisões para a roda

1. **Guardar o verso em vez do número de página.** Ao girar o celular ou ampliar a letra, o leitor procura a mesma linha na nova distribuição.
2. **Desenhar o caminho da música.** Segmentos maiores indicam seções com mais linhas, com limite de largura relativa. O ponto coral avisa de uma passagem difícil antes de chegar nela.
3. **Comparar o esforço no mesmo tom.** A sugestão de capo compara pestanas e posições para poupar a mão sem mudar o tom de quem canta.
4. **Emendar pela saída.** O Luau procura de três a oito acordes iguais entre o final e a entrada, na mesma ordem, afinação e capo. Ainda cabe ao músico conferir ritmo e duração.
5. **Tirar o andamento com a mão.** A média dos últimos toques no bpm permite ensaiar na velocidade da roda sem saber o número de antemão.
6. **Separar fila e diário.** O arquivo de repertórios permite levar a sequência a outra máquina sem incluir anotações, histórico e favoritos.

## Verificação

Com Node recente, rode `node --test *.test.mjs`. Os testes de harmonia incluem os TXT presentes em `cifras/`. Com Chrome, Playwright e o servidor local em execução, rode `node check-reader.cjs`. O teste percorre as versões disponíveis em seis combinações de tela e fonte, compara os acordes e procura colisões, cortes nas colunas, títulos isolados e grandes sobras no início. Confira a contagem de versões para distinguir uma instalação só com guias do catálogo completo.

## Baixar Desenho de Deus

O script abre a [cifra pública de Armandinho no Cifra Club](https://www.cifraclub.com.br/armandinho/desenho-de-deus/) em uma janela temporária do Google Chrome. Requer Node.js, Google Chrome e o módulo Playwright, já disponíveis neste Mac.

```sh
cd "/Users/leonamnagel/Documents/Cifras Note"
node baixar-desenho-de-deus.cjs
```

O destino é `~/Downloads/desenho-de-deus.txt`, em UTF-8. Se o arquivo já existir, o script o preserva. Se o acesso for negado ou a validação da página falhar, a resposta não é gravada.

O comando acima baixa apenas o TXT avulso. Para incluir as cifras no app, execute a rotina abaixo.

## Baixar o repertório inteiro

```sh
cd "/Users/leonamnagel/Documents/Cifras Note"
node baixar-repertorio.cjs
```

A rotina usa a lista de músicas e versões de `songs.js` e `repertorio.js`. Ela grava um TXT por música em `~/Downloads/cifras-note/`, com o nome `artista--musica.txt`. Reaproveita o download anterior de Desenho de Deus quando reconhecido. Os demais arquivos ausentes são baixados em sequência pelo Chrome.

Execute o comando novamente para completar downloads pendentes. Arquivos existentes são preservados. Se houver falhas, a rotina informa os títulos afetados, continua com os demais e termina com código de erro. A validação confere a página de origem nos downloads e verifica se o texto contém acordes reconhecidos pelo importador. A rotina também salva cópias em `cifras/` dentro do app. Se uma cópia já existir e for diferente, ela é preservada e a divergência é informada.

Ao abrir o [Cifras Note local](http://127.0.0.1:4183/), as cifras completas são carregadas automaticamente. Para alternar entre a cifra e o guia curto, clique no nome da versão. Se faltar um TXT, o guia curto continua disponível quando existir. Músicas sem guia aparecem quando o TXT está disponível. As versões importadas pelo usuário permanecem no navegador.

### Baixar também as simplificadas

Para procurar versões no catálogo inteiro, execute na pasta do projeto

```sh
node baixar-repertorio.cjs --simplificadas
```

Para uma ou mais músicas, acrescente os identificadores do catálogo

```sh
node baixar-repertorio.cjs --simplificadas armandinho/outra-vida nando-reis/all-star
```

O comando preserva a principal e consulta o menu de versões do Cifra Club, inclusive **Mais**. Guarda até três alternativas distintas por música que o site identifica como simplificadas ou fáceis. Se aparecer “Apenas menu principal”, a lista expandida não pôde ser conferida. Repita o comando para a música indicada. Uma versão numerada sem indicação de dificuldade fica fora da seleção.

Os arquivos ficam em `~/Downloads/cifras-note/` e em `cifras/`. Por exemplo, `armandinho--outra-vida.txt` continua sendo a principal. As alternativas usam sufixos como `--simplificada.txt` e `--simplificada-2.txt`. Cada arranjo mantém o tom e os acordes da fonte. Confira o tom e o capotraste no terminal durante o download. Clique em **Principal** ao lado do tom para escolher uma versão cadastrada em `alternatives.js`. O app lembra a escolha. Para alternativas novas ainda fora desse índice, use **… → Importar cifra** e escolha o TXT.

## Biblioteca

Clique no nome da música ou pressione `/`. Busque por título, artista, uma combinação dos dois ou trecho da letra. A busca aceita nomes sem acentos e o atalho `cbjr`. Use as setas para cima e para baixo para escolher, Enter para abrir e Esc para sair. A aba Artistas mostra o catálogo por intérprete. As estrelas e as últimas 30 músicas abertas ficam neste navegador.

## Acompanhar por voz (experimental)

No Chrome, abra a cifra completa e clique em **Voz** e **Ativar microfone**. Permita o microfone e cante a partir da página atual. O destaque acompanha as palavras em português do Brasil, sem impor andamento. O reconhecimento pode falhar com notas longas, ruído, violão ou várias pessoas cantando.

A opção **Antecipar a próxima coluna** vem marcada. Em três colunas, o verso reconhecido ou selecionado fica no meio, com o trecho anterior à esquerda e o próximo à direita. A primeira e a última coluna da música permanecem nas extremidades. Em duas colunas, o leitor estima quantas palavras faltam e antecipa a virada conforme o andamento observado. O destaque permanece no verso atual. Em uma coluna, a última frase cantada fica no rodapé até o reconhecimento do próximo trecho. A prévia mostra o que vem depois das colunas visíveis.

Com o microfone ligado, clique ou toque em um verso para acompanhar dali em diante, inclusive para repetir um trecho. Use a seta esquerda, o botão de voltar ou um toque à esquerda fora dos versos para recomeçar na primeira linha cantada da tela. Duas vezes em até 450 ms voltam à tela anterior. Um clique na letra cancela a contagem. Com a antecipação ativa, cada tela recua uma coluna. Sem microfone, voltar continua recuando uma página de imediato. Desmarque a opção antes de ativar o microfone para manter as viradas manuais por página. Toque no microfone para parar. Trocar de música mantém a escuta e reinicia o acompanhamento na nova cifra. Shift sozinho liga ou desliga a voz. Após a primeira confirmação, o botão e o atalho funcionam diretamente. A preferência de antecipação fica salva no navegador. Para mudá-la, use **… → Configurar voz**. Ocultar a aba, configurar a voz ou abrir a importação encerra a escuta. Recarregar a página deixa o microfone desligado.

O [laboratório de voz](laboratorio-voz.md) explica as decisões e como reproduzir os testes.

O serviço de fala do navegador pode usar a internet e enviar áudio para transcrição. O app mantém apenas algumas palavras recentes em memória durante a escuta. Não grava áudio nem salva as transcrições.
