# Cifras Note

Abra [o leitor local](http://127.0.0.1:4184/). Reutilize a porta 4184 para todas as atualizações. Só inicie o servidor se estiver parado, na pasta do projeto

```sh
python3 servir.py
```

No Mac, dois cliques em `abrir.command` ligam o servidor e abrem o Chrome. Deixe a janela do Terminal aberta enquanto usar.

O app usa HTML, CSS e módulos JS. Os TXT ficam fora do Git. Sem eles, a instalação abre os guias com trechos e aceita importações por texto ou arquivo. O endereço local vale apenas no próprio aparelho.

## Pastas

- `app/`: código e estilos do leitor. `app/piano/` guarda as amostras do pianinho
- `imagens/`: ícones e ilustração
- `cifras/`: textos que o app mostra. Fora do Git
- `originais/`: cópia intocada de cada download, com a origem. Fora do Git
- `gravacoes/`: gravações da roda. Fora do Git
- `nuvem/`: Worker e banco da versão hospedada no Cloudflare
- `ferramentas/`: downloads, auditoria e laboratório de voz
- `testes/`: testes automáticos
- `extensao/`: extensão do Chrome que acompanha a voz no site do Cifra Club
- `docs/`: ideias, pauta do luau e laboratório de voz

`index.html`, `sw.js` e `manifest.webmanifest` ficam na entrada porque o navegador os procura ali.

## Da primeira música à última

- Em local escuro, toque no sol do cabeçalho, ou da barra de seções no Palco, para usar o tema claro. A lua volta ao escuro. A escolha fica salva.
- Com a voz ligada, os versos já cantados ficam mais apagados. Na virada, a coluna desliza e o ponto de entrada pisca. Acordes que se repetem aparecem uma vez com a contagem, como **Em → G 4×**.
- Pressione **/** e procure uma música. **Enter** abre, **Shift + Enter** coloca na fila. Marque a estrela para recuperar a música depois.
- Clique em **Principal** para consultar a fonte ou escolher outro arranjo. **Tom** muda semitons e capotraste por versão. A forma é a posição na mão. O tom real é o resultado que se ouve. Confira avisos de afinação diferente.
- Clique em um acorde para ver o desenho. O app reconhece o acorde pelas notas, em qualquer grafia, e abre na forma usual mais simples. As formas usuais estão em `basic` e `movables`, em `app/harmony.js`. Quando a música se toca de outro jeito, os desenhos conferidos ficam em `app/formas.js`, por versão, e aparecem primeiro. Eles acompanham o tom e o capo. Uma versão adaptada aqui, como a **Fácil** de Preciso Dizer Que Eu Te Amo, entra em `app/alternatives.js` com `adaptada`, e as ferramentas de download a ignoram.
- Em **Tom**, ligue **Capo fácil** para tocar com acordes básicos em todas as músicas. O app escolhe a casa, da 1ª à 5ª, que tira mais pestanas sem mudar o tom, e os acordes aparecem pela forma da mão. Ao mudar o tom, ele recalcula. Se não houver pestana para tirar, o capo da cifra fica como está. Escolher uma casa à mão vale só para aquela música. Desligar devolve o capo de antes. `node testes/check-capo.cjs` confere o botão.
- **P** abre o Piano, nas músicas com melodia neste computador. Toque em um verso para ouvir a partir dele até o fim da música, ou até parar, com as teclas e as sílabas acesas. As notas acompanham o tom, que também muda nos botões **−** e **+** do piano. O capo não as altera. **Melodia**, **Ambos** e **Harmonia** escolhem o que toca: só harmonia serve para testar se você acha o tom. Os acordes são os da cifra e entram na sílaba em que ela os marca. Velocidade, repetição e oitava ficam em **…**. O piano só abre quando pedido, e trocar de música fecha. A escuta da voz pausa enquanto o piano está aberto. `node ferramentas/melodias.mjs artista/musica` procura um karaokê em MIDI e monta a melodia, e aceita um arquivo seu no fim do comando. Tudo fica em `melodias/` e `originais/melodias/`, fora do Git. `node testes/check-piano.cjs` confere o piano. Sem `cifras/` e `melodias/`, como num clone do GitHub, este teste e o do capo usam músicas inventadas de `testes/inventadas.cjs`.
- Passe o mouse em um acorde para ver o desenho, ou clique para fixar. Quando é a letra que rola e passa embaixo do mouse parado, nada abre. `node testes/check-acorde.cjs` confere.
- **O** ou **Ouvir** abre o vídeo da música no YouTube ao lado da cifra, sem cobrir nada. As de `app/videos.js` vêm com vídeo escolhido a dedo, e muitas outras com o clipe do Cifra Club. **Trocar vídeo** aceita o link de outra versão, guardada por música, e **Voltar ao vídeo de antes** desfaz. Trocar de música fecha o vídeo, para nada tocar sozinho; trocar de versão ou de tom o mantém aberto. A escuta da voz continua ligada com o vídeo. Se o player do YouTube ficar preto no meio, o vídeo reabre sozinho do ponto em que parou. Ao mudar o tom da cifra, o vídeo acompanha, se a extensão de `extensao-tom/` estiver instalada no Chrome do computador. Se o vídeo estiver em outro tom, acerte só ele em **Trocar vídeo**. Sem a extensão, e no celular, o vídeo toca no tom original. Para instalar, abra `chrome://extensions`, ligue o modo do desenvolvedor e carregue a pasta. A extensão usa o [Rubber Band](https://breakfastquay.com/rubberband/), sob a licença GPL. `node testes/check-ouvir.cjs` confere o player com um YouTube de mentira.
- No painel do **Ouvir**, **Karaokê** troca a gravação por uma versão para cantar por cima, e **Original** volta. Cada um guarda o próprio link e o próprio acerto de tom. O tom dos karaokês não foi medido: se não bater com a cifra, acerte em **Trocar vídeo**. KaraFun e Sing King não deixam o vídeo tocar fora do YouTube, então aparecem como atalho para abrir lá. `node ferramentas/karaokes.mjs` procura as músicas que faltam e monta `app/karaokes.js`: exige o mesmo artista e a mesma música, pelo menos 10 mil visualizações (mil nos canais de confiança), e pula vídeo que não toca aqui ou com várias críticas ao som, ao tom ou à letra nos primeiros comentários. O que foi achado fica em `karaokes/busca.json`, que não vai ao GitHub.
- **B** ou **Batida** mostra e toca a batida sugerida, com o som gerado no próprio app. As setas acendem no ritmo, e **−** e **+** mudam só o andamento. O botão aparece só nas músicas que têm batida. `node ferramentas/baixar-batidas.cjs --tudo` baixa as que faltam, com o vídeo de cada música, e `node ferramentas/batidas.mjs --videos` confere os vídeos e monta `batidas/indice.json`, que não vai ao GitHub. Para as batidas chegarem ao site, rode `node ferramentas/publicar.mjs --conteudo` antes de publicar. `node testes/check-batida.cjs` confere a tela e o som.
- Passe o mouse ou toque no acorde. Compare as posições, veja a pestana, o baixo e os dedos e marque para estudar. A estimativa de facilidade considera as posições sugeridas. A convenção aqui usa 9 como nona adicionada e 7(9) com a sétima. Confira notações ambíguas com a fonte.
- **S** abre o mapa. **F** entra no Palco e a seta no topo revela os controles. Tela cheia e bloqueio da suspensão dependem do aparelho. Use Espaço, setas, Page Up/Down, pedais que enviem essas teclas, toque lateral ou deslize horizontal.
- **Link direto para uma música:** `?musica=artista/nome` no fim do endereço abre o app nela, como em `?musica=armandinho/semente`. Se a música não existir, o app abre onde você parou.
- **Idioma da escuta:** sai da letra de cada música, em português ou inglês. Para trocar, use **Mais opções > Configurar voz** no computador ou **Ajustes > Voz nesta música** no celular. A escolha fica guardada por música. A voz local só existe em português.
- **No celular**, o app abre em uma tela própria, em pé ou deitado: a letra desce em uma coluna, como no modo Distância, com Músicas, microfone e Ajustes ao alcance do polegar. Toque num verso para ir até ele. Arraste para ler adiante, e o botão **Ao verso** traz a tela de volta. Com a voz ligada, ela volta sozinha depois de 12 segundos. Quando a escuta pula mais de dois versos, **Voltar** desfaz por 8 segundos. Sem verso novo por um tempo, o destaque vira contorno e o microfone mostra **Esperando**. Ajustes guarda o tamanho da letra, a luz (Escuro, Âmbar ou Claro), o tom, o idioma da escuta de cada música e as ferramentas. No celular, **Gravar** guarda só o acompanhamento, sem som, para não disputar o microfone com a escuta. `node testes/check-celular.cjs` confere tudo isso com toque e fala simulada.
- **D** liga o modo Distância, para ler a pouco mais de 2 metros. Uma coluna, letra de até 52 px e contraste máximo, em tela cheia. O bloco da letra se afasta da borda, com um terço do espaço livre à esquerda e dois à direita, até onde o verso mais longo permite. Toque em um verso para levar o marcador até ele, com ou sem voz. Sem voz, outro toque no mesmo verso tira o marcador. Com a voz ligada, o verso atual fica sempre a um quarto do topo e a letra sobe devagar. Com voz ou marcador, as setas andam um verso por vez. Sem eles, quase uma tela. As teclas **-** e **=** diminuem e aumentam a letra. Esse tamanho vale para todas as músicas. `node testes/check-distancia.cjs` confere o modo com fala simulada.
- **E** abre Ensaio. Isole um trecho para que o avanço ao final volte ao início dele. Toque no valor de bpm no ritmo desejado e ligue o metrônomo. As notas e os pontos difíceis pertencem à seção e à versão.
- Na Biblioteca, **Misturar** troca a ordem alfabética por uma sorteada e vale junto com os filtros, as favoritas e a página do artista. A escolha fica guardada. **A a Z** volta ao normal.
- **Luau** tem três partes. **Na fila** é o que toca a seguir: reordene, tire uma música ou use **Limpar fila**, que dá para desfazer. **N** toca a próxima. **Repertórios** são listas com nome: abra uma para tirar, reordenar ou adicionar músicas, ou ponha a lista inteira na fila. **Sugestões** traz listas prontas por clima e por estilo, com a quantidade de músicas de cada uma. Abra uma para ver todas, misturar, pôr na fila ou salvar como repertório. Lista sem música não aparece. **Progressões parecidas** acha até 60 músicas com a mesma sequência de acordes da atual, em qualquer tom: primeiro as que dão para tocar sem mudar tom nem capo, depois as de outro tom, e por fim as que só têm passagens em comum. O estilo de cada artista e o clima de cada música estão em `app/estilos.js` e somam com o que você marcar em **Marcar clima e estilo**. Artista novo no catálogo precisa entrar nesse arquivo, e há teste para isso. Música nova só entra em um clima se for posta lá. `node testes/check-biblioteca.cjs` confere a ordem, a fila, os repertórios e as sugestões.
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

## Extensão para o Cifra Club

Para tocar uma música que não está no app, direto no site, só no Chrome do computador.

1. Abra `chrome://extensions` e ligue **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha a pasta `extensao/`.
3. Abra uma cifra no Cifra Club e clique em **Voz**, no canto direito. Permita o microfone.

O verso cantado acende e fica perto do topo. Rolar a página pausa o movimento até a voz reconhecer o próximo verso. Com a voz ligada, clique em um verso para levar a posição até ele. A voz só procura dali em diante, então clique também para repetir um refrão que a cifra não escreve de novo.

Em **…** fica o idioma, deduzido pela letra e guardado por música. Cada idioma tem um pacote de voz. Se faltar, a extensão oferece **Baixar** ou **Usar online**. Online, o áudio vai para o serviço de voz do navegador, só depois dessa escolha, que fica guardada por idioma.

`extensao/nucleo/` é cópia de módulos de `app/`. Depois de mudar `match.js`, `palpite.js` ou `parser.js`, rode `node ferramentas/montar-extensao.mjs` e recarregue a extensão. `node testes/check-extensao.cjs` confere tudo com página e fala simuladas. Se o site mudar, a leitura da página está em `extensao/leitura.js`.

## Verificação

Com Node recente, rode `node --test testes/*.test.mjs`. Os testes de harmonia incluem os TXT presentes em `cifras/`. Com Chrome, Playwright e o servidor local em execução, rode `node testes/check-reader.cjs`. O teste percorre as versões disponíveis em seis combinações de tela e fonte, compara os acordes e procura colisões, cortes nas colunas, títulos isolados e grandes sobras no início. Confira a contagem de versões para distinguir uma instalação só com guias do catálogo completo.

## Baixar Desenho de Deus

O script abre a [cifra pública de Armandinho no Cifra Club](https://www.cifraclub.com.br/armandinho/desenho-de-deus/) em uma janela temporária do Google Chrome. Requer Node.js, Google Chrome e o módulo Playwright, já disponíveis neste Mac.

```sh
cd "/Users/leonamnagel/Documents/Cifras Note"
node ferramentas/baixar-desenho-de-deus.cjs
```

O destino é `~/Downloads/desenho-de-deus.txt`, em UTF-8. Se o arquivo já existir, o script o preserva. Se o acesso for negado ou a validação da página falhar, a resposta não é gravada.

O comando acima baixa apenas o TXT avulso. Para incluir as cifras no app, execute a rotina abaixo.

## Baixar o repertório inteiro

```sh
cd "/Users/leonamnagel/Documents/Cifras Note"
node ferramentas/baixar-repertorio.cjs
```

A rotina usa a lista de músicas e versões de `songs.js` e `repertorio.js`. Ela grava um TXT por música em `originais/`, com o nome `artista--musica.txt`. Reaproveita o download anterior de Desenho de Deus quando reconhecido. Os demais arquivos ausentes são baixados em sequência pelo Chrome.

Execute o comando novamente para completar downloads pendentes. Arquivos existentes são preservados. Se houver falhas, a rotina informa os títulos afetados, continua com os demais e termina com código de erro. A validação confere a página de origem nos downloads e verifica se o texto contém acordes reconhecidos pelo importador. A rotina também salva cópias em `cifras/` dentro do app. Se uma cópia já existir e for diferente, ela é preservada e a divergência é informada.

Ao abrir o [Cifras Note local](http://127.0.0.1:4184/), as cifras completas são carregadas automaticamente. Para alternar entre a cifra e o guia curto, clique no nome da versão. Se faltar um TXT, o guia curto continua disponível quando existir. Músicas sem guia aparecem quando o TXT está disponível. As versões importadas pelo usuário permanecem no navegador.

### Baixar também as simplificadas

Para procurar versões no catálogo inteiro, execute na pasta do projeto

```sh
node ferramentas/baixar-repertorio.cjs --simplificadas
```

Para uma ou mais músicas, acrescente os identificadores do catálogo

```sh
node ferramentas/baixar-repertorio.cjs --simplificadas armandinho/outra-vida nando-reis/all-star
```

O comando preserva a principal e consulta o menu de versões do Cifra Club, inclusive **Mais**. Guarda até três alternativas distintas por música que o site identifica como simplificadas ou fáceis. Se aparecer “Apenas menu principal”, a lista expandida não pôde ser conferida. Repita o comando para a música indicada. Uma versão numerada sem indicação de dificuldade fica fora da seleção.

Os arquivos ficam em `originais/` e em `cifras/`. Por exemplo, `armandinho--outra-vida.txt` continua sendo a principal. As alternativas usam sufixos como `--simplificada.txt` e `--simplificada-2.txt`. Cada arranjo mantém o tom e os acordes da fonte. Confira o tom e o capotraste no terminal durante o download. Clique em **Principal** ao lado do tom para escolher uma versão cadastrada em `alternatives.js`. O app lembra a escolha. Para alternativas novas ainda fora desse índice, use **… → Importar cifra** e escolha o TXT.

## Baixar e cadastrar a seleção do luau

A [pauta](docs/selecao-luau.md) deu origem à [lista de caminhos públicos do Cifra Club](ferramentas/luau-lista.json). Cada entrada agrupa o identificador do artista, o nome exibido pela fonte e os caminhos das músicas. Na pasta do projeto, com Chrome e Playwright disponíveis, escolha um dos comandos.

```sh
# Percorrer a seleção inteira
node ferramentas/baixar-luau.cjs

# Conferir apenas algumas músicas
node ferramentas/baixar-luau.cjs papas-na-lingua/eu-sei so-pra-contrariar/depois-do-prazer

# Verificar os arquivos locais e cadastrar novos itens sem consultar o site
node ferramentas/baixar-luau.cjs --indexar
```

A rotina busca a principal e até três simplificadas distintas, preserva os TXT existentes e verifica o artista, a URL, a versão e a integridade da cópia. Os originais e registros de origem ficam em `originais/`. A pasta `cifras/` guarda as cópias do app. O índice `luau-catalogo.js` recebe apenas metadados de novos itens verificados. Ajustes existentes têm precedência. Uma cópia divergente ou sem registro precisa de conferência e não é sobrescrita.

Para as músicas sem simplificada, `node ferramentas/baixar-faceis.cjs` procura no menu do site outra versão da mesma música com menos esforço de pestanas e trocas. Sem uma que seja de fato mais fácil, não baixa nada. O arquivo recebe o sufixo `--simplificada--código.txt`.

Cada comando termina com a auditoria de todo o catálogo local. O código 0 indica execução sem pendências técnicas ou de revisão musical, 1 indica erro e 2 indica revisão musical. A adequação à voz de quem canta depende de ensaio. Após atualizar o catálogo, recarregue o app online e confira a contagem em **Disponível offline** antes de desconectar.

A forma e o tom vêm da versão selecionada. Em *Tempos Modernos*, a principal indica todas as cordas um tom abaixo (`tuning: -2`). Em *Depois da Curva*, a afinação DADGAD não corresponde a um deslocamento uniforme. O app sinaliza a afinação, identifica os desenhos como padrão e evita recomendar capotraste ou transições de medley com outra afinação.

## Início

O app abre na tela de início. Nela dá para buscar, continuar a última música, tocar a fila, abrir um repertório ou escolher por estilo e clima. **Que tal uma destas?** mistura músicas que a pessoa já toca com outras para conhecer, e **Trocar** sorteia de novo. A marca no topo, a tecla **H**, o botão **Início** da Biblioteca e o dos Ajustes no celular voltam para ela, e a escuta por voz para. Recarregar a página no meio de uma música continua nela, e o link de uma música abre direto na cifra. `node testes/check-inicio.cjs` confere essa tela.

## Biblioteca

Clique no nome da música ou pressione `/`. Busque por título, artista, uma combinação dos dois ou trecho da letra. A busca aceita nomes sem acentos e o atalho `cbjr`. Use as setas para cima e para baixo para escolher, Enter para abrir e Esc para sair. A aba Artistas mostra o catálogo por intérprete. Com a música aberta, a estrela na barra das seções ou a tecla **V** favorita sem voltar à lista. As estrelas e as últimas 30 músicas abertas ficam neste navegador.

Deixe o mouse parado quase um segundo sobre uma música para ver um trecho da letra, com o começo e o refrão quando a cifra o indica. As seguintes aparecem mais rápido. `node testes/check-previa.cjs` confere essa prévia.

As cifras aparecem sem tablatura, sem riff e sem os acordes que só serviam de legenda da digitação. Trechos seguidos só de acordes viram um só. Os arquivos em `cifras/` continuam completos.

## Acompanhar por voz (experimental)

No Chrome, abra a cifra completa e clique em **Voz** ou pressione **Shift**. Se o Chrome pedir, permita o uso do microfone. Cante a partir da página atual. O destaque acompanha as palavras em português do Brasil, sem impor andamento. Versos em inglês também são comparados pelo som, com sotaque brasileiro. Assim, *tu gueda* vale por *together*. O reconhecimento pode falhar com notas longas, ruído, violão ou várias pessoas cantando.

A opção **Antecipar a próxima coluna** vem marcada. Em três colunas, o verso reconhecido ou selecionado fica no meio, com o trecho anterior à esquerda e o próximo à direita. A primeira e a última coluna da música permanecem nas extremidades. Ao reconhecer com segurança um dos dois últimos versos do meio, tudo anda uma coluna: o verso atual vai para a esquerda, ainda destacado, e o próximo trecho ocupa o meio. Um verso tocado com o dedo não provoca esse movimento, só o seguinte. Em duas colunas, o leitor antecipa a virada ao reconhecer com segurança um dos dois últimos versos da segunda coluna. O destaque permanece no verso atual. Em uma coluna, a última frase cantada fica no rodapé até o reconhecimento do próximo trecho. A prévia mostra o que vem depois das colunas visíveis.

Com o microfone ligado, clique ou toque em um verso para acompanhar dali em diante, inclusive para repetir um trecho. Use a seta esquerda, o botão de voltar ou um toque à esquerda fora dos versos para recomeçar na primeira linha cantada da tela. Duas vezes em até 450 ms voltam à tela anterior. Um clique na letra cancela a contagem. Com a antecipação ativa, cada tela recua uma coluna. Sem microfone, voltar continua recuando uma página de imediato. Desmarque a opção antes de ativar o microfone para manter as viradas manuais por página. Toque no microfone para parar. Trocar de música mantém a escuta e reinicia o acompanhamento na nova cifra. Shift sozinho liga ou desliga a voz. A preferência de antecipação fica salva no navegador. Para mudá-la, use **… → Configurar voz**. Ocultar a aba, configurar a voz ou abrir a importação encerra a escuta. Recarregar a página deixa o microfone desligado.

O destaque só passa ao próximo verso quando a voz começa a cantá-lo. Terminado um verso, basta uma palavra do seguinte. O texto chega cerca de um segundo depois da voz. Antes disso nada acende nem se move, mesmo com o ritmo regular. Se um verso inteiro passa sem texto, ele abre uma escuta nova. O fundo do verso cantado é `--verse`, em `style.css`.

Com várias pessoas cantando, o leitor prefere os versos próximos. Se alguém canta atrasado, o destaque fica onde está. Depois de um salto, volta ao trecho anterior se dois versos seguidos só fizerem sentido lá.

Para analisar uma roda de verdade, toque no círculo discreto à direita da barra de seções, presente também no Palco. Ele liga a voz e grava o som do microfone, o texto reconhecido, a posição e os seus toques. Se o destaque errar, toque no verso certo ou use as setas. Toque de novo para parar. O arquivo leva data, artista e música no nome, como `roda-2026-12-20T11-26-07--armandinho--a-ilha.json`, e vai direto para `gravacoes/`. Ele começa com um resumo: músicas abertas, versão, tom, capo, duração e trechos sem texto reconhecido. Na versão hospedada, ele vai para o armazenamento privado do app e `ferramentas/publicar.mjs` o traz para `gravacoes/`. Se o envio falhar, ele é baixado em Downloads. Se alguém esquecer ligado, a gravação para e é salva sozinha em 30 minutos. Trocar de música não interrompe: o arquivo registra cada música aberta. A ficha da música e os versos entram quando são novos. Nas viradas de página seguintes, a entrada vem marcada como `repetida`, e o campo `igual` aponta o tempo da entrada completa com a ficha e os versos. Abrir o piano ou a batida rearruma as páginas, e o novo arranjo entra completo uma vez. Enquanto grava, o tempo aparece em vermelho. O arquivo contém a voz de quem está por perto: avise a roda e não o coloque no Git.

O leitor usa a versão A, escolhida após o teste de canto com violão. O [laboratório de voz](docs/laboratorio-voz.md) explica as decisões e como reproduzir os testes.

O serviço de fala do navegador pode usar a internet e enviar áudio para transcrição. Fora da gravação iniciada por você, o app mantém apenas algumas palavras recentes em memória durante a escuta. Não grava áudio nem salva as transcrições por conta própria.

## Afinador

Abra **Mais opções** e **Afinador**. Escolha violão (E A D G B E) ou ukulele (G C E A) e toque uma corda de cada vez. O afinador mostra a corda, se está baixa ou alta e quando afinou. O número ao lado da corda é a distância em centésimos de semitom. *Afinada* só aparece até 3 centésimos do ponto, depois de a corda assentar. Se a corda estiver muito frouxa, toque na letra dela para fixar o alvo.

O som é analisado no próprio aparelho, sem gravar nem enviar. O acompanhamento por voz pausa enquanto o afinador está aberto e volta ao fechar, se estava ligado.

Para testar a tela com cordas simuladas, rode `node testes/check-afinador.cjs` com o app local aberto. Use `CIFRAS_URL` para apontar para outra porta.

## Aquecimento de voz

Toque em **Aquecer** na página inicial ou, com uma música aberta, em **Mais opções** e **Aquecimento de voz** (no celular, **Ajustes** e **Aquecer**). Há uma versão rápida e uma completa, na ordem de fazer. No bocejo, um balão enche e esvazia no tempo da respiração. O pianinho toca cada exercício uma vez para ouvir e depois sobe de meio em meio tom e volta, terminando na nota mais grave escolhida: Dó, Si ou Lá. A escolha fica guardada. Os exercícios estão em `app/exercicios.js`.

A escuta da voz pausa enquanto a tela está aberta. Para testar, rode `node testes/check-aquecimento.cjs` com o app local aberto.

## O que a gente toca

**Mais opções > O que a gente toca** mostra as músicas e os artistas mais tocados, os artistas muito tocados com até três músicas no app, as músicas largadas cedo e as que ainda não foram tocadas.

Cada vez guarda música, versão, artista, tom, data, tempo na tela, versos acompanhados pela voz, viradas e até onde foi. Conta como tocada a partir de 1 minuto e meio com versos, viradas ou a música inteira na tela. Menos de 10 segundos não entra. O tempo para com uma janela aberta, com a aba escondida ou depois de 4 minutos sem uso. Os limites estão em `tocadas.js`.

Tudo fica neste navegador, sem áudio nem texto reconhecido. Dá para desligar e apagar na mesma tela. O backup completo leva o histórico. Guarda as últimas 3000 vezes.

Para conferir no navegador, rode `node testes/check-historico.cjs` com o app local aberto.

## Controle de qualidade das cifras

Na pasta do projeto, com Node, Playwright e Google Chrome instalados, execute

```sh
node ferramentas/baixar-repertorio.cjs --audit-all
```

O lote de downloads chama a mesma auditoria ao terminar. Os atalhos `--validate`, `--visual-test` e `--repair` executam o ciclo inteiro sem rede e sem regravar os originais. Use uma flag por vez. O script avulso de Desenho de Deus valida a extração e salva apenas em Downloads. A auditoria do acervo trabalha com a pasta `cifras/`.

Cada execução produz uma pasta privada em `~/Cifras-Note-auditoria/execucao-…/`. Abra `index.html` para ver os diagnósticos por versão. Consulte `telas.json` para localizar páginas e capturas, `testes.txt` para as regressões e `ultima/relatorio.json` na raiz das auditorias para automação. As imagens podem mostrar cifras. Mantenha-as locais.

- **Saída 0** indica que não há falha técnica nem revisão musical bloqueante. Confira ressalvas e pendências vocais no relatório.
- **Saída 1** indica falha técnica, arquivo ausente, versão fora do catálogo, quebra de regressão ou falha no download. Um arquivo novo sem metadados precisa ser registrado em `alternatives.js` antes de ser liberado.
- **Saída 2** sinaliza revisão musical. O relatório identifica quais versões e por quê. A saída do lote mantém precedência de falhas de download.

### Evidências e limites

1. O downloader exige duas leituras iguais do bloco em até três tentativas. Rejeita ciclos, HTML de erro, texto inválido e dados insuficientes para importação automática. Novas extrações do lote gravam `.txt.json` junto ao original em `originais/` com endereço, data, indicação de tom, afinação, capo e SHA-256. A igualdade entre cópias antigas não comprova a integridade histórica da página original.
2. O parser preserva o texto bruto e normaliza a representação para tocar. Interpreta marcações técnicas, separa saídas de repetições e mantém avisos da fonte fora do índice de voz. Um segundo leitor compara palavras, símbolos, posições, títulos e repetições. O teste percorre deslocamentos de −11 a +11, retirada do capo e sugestões de digitação. A recomendação considera esforço e pestanas. Não estima extensão vocal.
3. O Chrome usa os arquivos reais do projeto em contexto isolado, com a rede interceptada. O auditor percorre as páginas com os controles do app, mede texto e acordes e compara o conteúdo renderizado. A matriz em `audit-browser.cjs` inclui tela cheia, zoom até 44 px, transposição, posição recomendada e ausência de capo. O leitor volta a medir margens até três vezes. A prévia reduz a fonte até 14 px, permite quebra e, se preciso, conserva somente o começo tocável com palavras e acordes inteiros. A página seguinte mantém o conteúdo completo.
4. O auditor salva a primeira imagem de cada tipo de problema por configuração e versão e registra as demais ocorrências por página. Roda os testes `*.test.mjs` e `*.test.cjs`. Para exercitar a escuta simulada use `node testes/check-voice.cjs` e `node ferramentas/voice-lab.mjs --model=app`. Para testar sessão e importação offline, rode `node testes/check-session.cjs` com o app local na porta 4184.
5. Cifras particulares importadas pelo formulário ficam no navegador. Ao salvar, o app confere estrutura musical e dimensões das páginas na tela atual. Para ver os alertas musicais, abra o seletor de versão. O processo de terminal não lê o armazenamento privado do Chrome.

A verificação da âncora compara o ponto escrito na fonte com a sílaba exibida. Não identifica uma sílaba errada já presente na fonte nem prova a completude de uma gravação. A ausência da tônica e diferenças entre versões são indícios para revisão, inclusive em relativos maiores e menores. Os guias curtos são verificados separadamente. Os resultados de voz usam texto, sem captura de microfone.

### Afinação registrada

A afinação relativa à padrão usa semitons. `tuning: -1` indica meio tom abaixo, com capo aplicado separadamente. Conferência nas fichas do Cifra Club de [Lugar ao Sol](https://www.cifraclub.com.br/charlie-brown-jr/lugar-ao-sol/) (capo 2), [Zóio de Lula](https://www.cifraclub.com.br/charlie-brown-jr/zoio-de-lula/), [Te Levar Daqui](https://www.cifraclub.com.br/charlie-brown-jr/te-levar/), [Não Deixe o Mar Te Engolir](https://www.cifraclub.com.br/charlie-brown-jr/nao-deixe-mar-te-engolir/), [Não É Sério](https://www.cifraclub.com.br/charlie-brown-jr/nao-serio/) e [Dias de Luta, Dias de Glória](https://www.cifraclub.com.br/charlie-brown-jr/dias-de-luta-dias-de-gloria/). A correção fica em `repertorio.js` e não modifica os TXT nem as preferências pessoais.

## Som do piano

O pianinho toca amostras do [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3), de Alexander Holm, sob a licença [Creative Commons Atribuição 3.0](https://creativecommons.org/licenses/by/3.0/). Foram usadas as cópias em MP3 do [Tone.js](https://github.com/Tonejs/audio/tree/master/salamander): 22 notas, uma a cada três semitons, de Lá 1 a Dó 7. Cada uma foi reduzida a 6 segundos, em mono e 64 kbps, com o silêncio inicial removido e o final esmaecido, somando cerca de 1 MB em `app/piano/`. As notas intermediárias usam a amostra mais próxima, com a altura ajustada. O service worker guarda as amostras para uso sem internet. Enquanto elas carregam, o piano usa um som sintetizado de reserva.

O som serve para aprender a melodia, inclusive em outro tom. Por isso cada nota da melodia leva, por baixo do piano, um tom suave e sem vibrato que dura a nota inteira, como a voz. A melodia passa quase sem eco e mais alta. Os acordes ficam mais baixos e ao fundo.

## Na nuvem

O app pode ficar hospedado no Cloudflare, atrás do login do Cloudflare Access. As cifras são de terceiros: não publique sem login. Os downloads continuam no computador.

```bash
node ferramentas/publicar.mjs
```

A cada envio para a `main`, o Cloudflare roda os testes e publica sozinho com `--github`, sem o computador. As cifras e as melodias não estão no GitHub: vêm de um armazenamento privado. Rode o comando acima depois de baixar músicas novas, para guardar o conteúdo e publicar. Ele só publica se o código daqui for igual ao da `main`.

O site abre em `cifrasnote.leonamnagel.com.br` e no endereço `workers.dev`, com o mesmo login. O domínio está ligado ao Worker no painel do Cloudflare e definido em `DOMAIN`, em `ferramentas/publicar.mjs`. O comando confere se o login está na frente dos dois, monta `nuvem/site/` com o app, as cifras e as melodias, publica e traz as gravações novas. Sem o login, ele para antes de enviar. A montagem junta todas as cifras num pacote, marca a versão no `sw.js` e escreve os cabeçalhos de segurança. O app publicado abre do cache e baixa a versão nova em segundo plano. Quem acabou de entrar passa para ela sozinho em alguns segundos. Quem já tocou na tela recebe o aviso **Versão nova pronta**, ou a troca acontece com o app escondido. A regra está em `app/versao.js`, e `node testes/check-versao.cjs` confere a troca. `originais/`, `gravacoes/` e `dados/` nunca sobem. Com `--gravacoes`, só baixa as gravações.

Os dados da conta ficam em `nuvem/conta.json`, fora do Git, com os campos `nome`, `endereco`, `equipe`, `aud`, `conta`, `kv`, `d1` e `conteudo`. Na publicação automática, o mesmo JSON vem da variável `CIFRAS_CONTA`. Na primeira vez, crie o banco com `nuvem/banco.sql`, publique com `--vazio`, ligue o Access no endereço e só então publique tudo.

### QA

A QA é uma cópia separada, em `cifras-note-qa.leonamnagel.workers.dev`, para testar um ramo antes da `main`. Ela tem Worker, login, gravações e ajustes próprios, e mostra o selo **QA** com o nome do ramo.

```bash
node ferramentas/publicar.mjs --qa
node ferramentas/publicar.mjs --qa fix/qa-lote4
```

O primeiro comando publica a pasta atual, inclusive o que ainda não tem commit. O segundo publica outro ramo, sem trocar de pasta. As cifras, melodias e batidas vêm do armazenamento do site principal, só para leitura: música nova aparece na QA depois do publicar normal. Um ramo antigo, sem o `--qa` no `publicar.mjs`, ignora a opção e segue como publicação normal. Para ele, use sempre o segundo comando, a partir de uma pasta que já tenha o `--qa`.

Os dados ficam em `nuvem/conta-qa.json`, fora do Git, com `nome`, `endereco`, `aud`, `kv`, `d1` e `banco`. O restante vem de `conta.json`. O comando para se algum desses campos for do site principal, confere o login antes e depois do envio e tira a QA do ar se ela ficar aberta.

Os ajustes são separados por pessoa e sincronizam entre os aparelhos dela. Só o que mudou é enviado. Sem rede, a mudança espera no navegador. Cada gravação pode ter até 25 MB, com 20 por dia e 300 MB no total por pessoa.
