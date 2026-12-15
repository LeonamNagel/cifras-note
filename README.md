# Baixar Desenho de Deus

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

Ao abrir o [Cifras Note local](http://127.0.0.1:4183/), as cifras completas são carregadas automaticamente. Para alternar entre a cifra e o guia curto, abra as informações da música. Se faltar um TXT, o guia curto continua disponível quando existir. Músicas sem guia aparecem quando o TXT está disponível. As versões importadas pelo usuário permanecem no navegador.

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

Os arquivos ficam em `~/Downloads/cifras-note/` e em `cifras/`. Por exemplo, `armandinho--outra-vida.txt` continua sendo a principal. As alternativas usam sufixos como `--simplificada.txt` e `--simplificada-2.txt`. Cada arranjo mantém o tom e os acordes da fonte. Confira o tom e o capotraste no terminal durante o download. O app continua abrindo a principal. Para experimentar uma alternativa, use **Importar** e escolha o TXT.

## Biblioteca

Clique no nome da música ou pressione `/`. Busque por título, artista, uma combinação dos dois ou trecho da letra. A busca aceita nomes sem acentos e o atalho `cbjr`. Use as setas para cima e para baixo para escolher, Enter para abrir e Esc para sair. A aba Artistas mostra o catálogo por intérprete. As estrelas e as últimas 30 músicas abertas ficam neste navegador.

## Acompanhar por voz (experimental)

No Chrome, abra a cifra completa e clique em **Voz** e **Ativar microfone**. Permita o microfone e cante a partir da página atual. O destaque acompanha as palavras em português do Brasil, sem impor andamento. O reconhecimento pode falhar com notas longas, ruído, violão ou várias pessoas cantando.

A opção **Antecipar a próxima coluna** vem marcada. Quando a voz chega às duas últimas linhas cantadas da segunda coluna, a primeira sai e uma nova entra pela direita. O destaque permanece no verso atual. Em uma coluna, a última frase cantada fica no rodapé até o reconhecimento do próximo trecho. A prévia mostra o que vem depois das colunas visíveis.

Com o microfone ligado, clique ou toque em um verso para acompanhar dali em diante, inclusive para repetir um trecho. Use a seta esquerda, o botão de voltar ou um toque à esquerda fora dos versos para recomeçar na primeira linha cantada da tela. Duas vezes em até 450 ms voltam à tela anterior. Um clique na letra cancela a contagem. Com a antecipação ativa, cada tela recua uma coluna. Sem microfone, voltar continua recuando uma página de imediato. Desmarque a opção antes de ativar o microfone para manter as viradas manuais por página. Toque no microfone para parar. Trocar de música mantém a escuta e reinicia o acompanhamento na nova cifra. Shift sozinho liga ou desliga a voz. Após a primeira confirmação, o botão e o atalho funcionam diretamente. A preferência de antecipação fica salva no navegador. Para mudá-la, abra as informações da cifra e escolha **Configurar voz**. Ocultar a aba, abrir as informações ou importar encerra a escuta. Recarregar a página deixa o microfone desligado.

O serviço de fala do navegador pode usar a internet e enviar áudio para transcrição. O app mantém apenas algumas palavras recentes em memória durante a escuta. Não grava áudio nem salva as transcrições.
