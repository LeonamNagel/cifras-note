# Plano: Cifras Note em Rattle

Segunda versão do Cifras Note, em outro repositório, para experimentar a Rattle. O app atual não muda.

## O que sai no fim

Um leitor simples que abre no navegador: lista as músicas, mostra letra e acordes e troca o tom. A leitura da cifra e a troca de tom são escritas em Rust, no formato que a Rattle aceita. A tela é uma camada fina de JavaScript.

A entrega tem duas etapas:

1. **Neste Mac, do começo ao fim.** Código em Rust, comparado com o app atual em todas as cifras, e página funcionando. É o que o prompt 1 executa.
2. **Num Linux x86-64.** Compilar o mesmo código com a Rattle e provar a primeira propriedade. É o prompt 2, para quando houver a máquina.

Até a etapa 2 terminar, o projeto é Rust preparado para Rattle. Nada pode ser chamado de provado ou de compilado em Rattle antes disso.

## Fatos conferidos em 19/12/2026

**Rattle** ([repositório oficial](https://github.com/anthropics/rattle), commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`)

- Prévia de pesquisa, publicada em 17/12/2026. Sem manutenção e sem auditoria de segurança.
- Só gera programa para Linux x86-64. Não há compilador pronto oficial.
- Gerar o compilador leva de 4 a 6 horas em 12 núcleos, com 32 GB de memória. Depois, usá-lo pede 16 GB, AVX2 e cerca de 10 GB de disco.
- Aceita arquivos `.rs` no "dialeto Rust". Neles não dá para escrever contratos. Contratos exigem arquivo `.rt`.
- Não tem gerenciador de pacotes, macros procedurais nem `include_bytes!`. Por isso o núcleo não pode ter dependências externas.
- Já existem compiladores prontos e um gerador de WebAssembly feitos por terceiros. Este plano não usa nenhum.

**Este Mac:** ARM, 8 núcleos, 8 GB de memória, 66 GB livres em disco, Node 26. Não tem Rust nem Docker.

**App atual**

- 756 cifras em `cifras/`, com 9.916 seções e 30.767 linhas depois da leitura.
- Todas usam só caracteres comuns e acentos já compostos (NFC). Nenhuma tem `\r`. O único espaço especial é o U+00A0, 281 vezes.
- Ler tudo e gerar 17.388 trocas de tom em JavaScript leva menos de 2 segundos. Comparar as duas versões por completo é barato.

## Decisões já tomadas

| Assunto | Decisão |
|---|---|
| Pasta | `/Users/leonamnagel/Documents/cifras-note-rattle`, Git local, sem remoto |
| Referência | O JavaScript do app atual, importado só para leitura |
| Cifras | Lidas da pasta original. Nunca copiadas para o novo repositório |
| Dependências do núcleo | Nenhuma. Só a biblioteca padrão, sem `unsafe` |
| Navegador | Rust oficial para WebAssembly (`wasm32-unknown-unknown`), sem `wasm-bindgen` |
| Porta | 4185. A 4184 é do app atual |
| Fora do escopo | Voz, gravação, afinador, diagramas de acorde, histórico, busca de versos, uso offline |

## Estrutura

```
cifras-note-rattle/
  README.md           o que é, como abrir, o que foi verificado e o que não foi
  Cargo.toml          espaço de trabalho do Rust
  nucleo/             leitura e troca de tom. É o que a Rattle vai compilar
    BUILD.bazel
    src/lib.rs  texto.rs  acorde.rs  cifra.rs  tom.rs
  comparador/         programa que gera os resultados do núcleo em JSON
  referencia/         gerar.mjs e comparar.mjs, com o JavaScript atual
  ponte-web/          expõe o núcleo ao navegador. Só aqui pode haver unsafe
  web/                index.html, app.js e style.css
  prova/tom/          rascunho do contrato em Rattle (.rt)
  rattle/             roteiro para o Linux
  servir.py           servidor local, só leitura
  verificar.sh        roda todas as conferências e termina com 0 ou 1
```

## Etapa 1, neste Mac

### Fase 0. Preparação

1. Conferir que `app/parser.js`, `app/harmony.js` e `cifras/` existem no projeto original. Se faltarem, parar e avisar.
2. Guardar uma impressão do projeto original: `git rev-parse HEAD`, o resumo SHA-256 de `git status --porcelain` e o de cada arquivo em `app/`.
3. Instalar o Rust pelo instalador oficial, sem mexer nos arquivos do shell:
   `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --no-modify-path`
4. Usar `$HOME/.cargo/bin` no `PATH` só durante os comandos. Adicionar `clippy` e o alvo `wasm32-unknown-unknown`.
5. Clonar o repositório oficial da Rattle numa pasta temporária, no commit acima. Serve só para ler documentação e biblioteca. Não compilar nem executar nada dele.
6. Criar a pasta, `git init` e o `.gitignore` com `target/`, `*.wasm`, resultados gerados e qualquer `.txt` de cifra.

### Fase 1. Referência

1. `gerar.mjs` importa os módulos originais e grava em `referencia/saida/`:
   - `parse()` e `playable()` das 756 cifras;
   - `isChord()` de todas as palavras distintas das cifras;
   - `transpose()` de cada acorde distinto, de -11 a 11, com sustenidos e com bemóis;
   - `arrange()` de cada cifra com os dados do catálogo (tom, forma, capotraste), de -11 a 11 semitons e capotraste de 0 a 9.
2. Para as combinações de `arrange()`, gravar o resumo SHA-256 de cada resultado e regenerar o texto só onde houver diferença.
3. Gravar no topo o SHA-256 de cada módulo usado.
4. Definir um JSON canônico: ordem fixa de campos e campo ausente omitido. `comparar.mjs` mostra o arquivo, a seção e os dois valores da primeira diferença.

### Fase 2. Acordes e tom

Portar `isChord`, `transpose`, a escolha entre sustenido e bemol, `transposeKey`, `arrange` e `chordList`, de `parser.js` e `harmony.js`.

**Cuidados**

- Escrever os reconhecedores à mão. A Rattle não tem expressões regulares.
- `♭`, `♯`, `°`, `ø`, `º`, `Δ` ocupam mais de um byte. Trabalhar com `Vec<char>`, nunca com posições de byte.
- `undefined` do JavaScript vira `Option`. Texto vazio e ausência são coisas diferentes no original.

### Fase 3. Leitura da cifra

Portar `chordRow`, `align`, `heading`, `withoutTabs`, `parse`, `playable` e `merge`, nessa ordem. Conferir contra a referência depois de cada função que tenha saída própria.

**Cuidados**

- Colunas dos acordes contam caracteres. Nas cifras atuais isso dá o mesmo valor que o JavaScript.
- `\s` e `trim()` do JavaScript incluem U+00A0 e U+FEFF. Criar uma função própria de espaço.
- `/i` sem `/u` e `\b` do JavaScript têm regras próprias. `\b` só considera letra sem acento, número e `_`. Reproduzir o comportamento, mesmo quando parecer estranho.
- Busca gulosa e preguiçosa (`.+` e `.+?`) mudam o resultado em linhas com vários parênteses.
- `normalize('NFC')`: as cifras atuais já estão em NFC. Compor os acentos do português e registrar o limite no README.
- Copiar também os comportamentos que parecem erro. O objetivo é ser igual. Anotar as suspeitas no README, sem corrigir.

### Fase 4. Casos e robustez

1. Portar para Rust os casos de `testes/parser.test.mjs` e os de transposição e `arrange` de `testes/harmony.test.mjs`.
2. Testar as 144 combinações de nota e passos: subir e descer o mesmo tanto volta à mesma **nota**. Não vale para a **grafia**: `Bb` sobe e desce e volta como `A#`, por regra do app atual.
3. Passar textos vazios, só espaços, colchetes abertos, linhas enormes e acentos decompostos. Nada pode travar o programa.
4. Provar que a comparação pega erro: quebrar de propósito uma regra do tom e uma da leitura, ver a comparação falhar e desfazer.

### Fase 5. Página

1. `ponte-web` recebe texto e opções e devolve JSON pela memória do WebAssembly.
2. `servir.py` escuta só em `127.0.0.1:4185`, aceita só `GET` e entrega `web/`, o `.wasm` e os `.txt` da pasta original de cifras. Nenhum outro caminho.
3. A tela tem busca, letra com acordes sobre as sílabas, botões de tom e capotraste, tema claro e escuro e tamanho de letra. Visual próximo do app atual, sem copiar a tela inteira.
4. O texto das cifras entra com `textContent`, nunca como HTML.
5. No rodapé, pequeno: "Núcleo em Rust, preparado para Rattle".

### Fase 6. Preparação para a Rattle

1. `nucleo/BUILD.bazel` com `rattle_library` e dependência de `@rattle//library/std`. A raiz `src/lib.rs` é aceita.
2. Conferir na biblioteca da Rattle, no clone, que cada método de texto, lista e mapa usado no núcleo existe. Trocar o que não existir. Registrar a lista em `rattle/compatibilidade.md`, com o arquivo onde cada método foi achado.
3. `prova/tom/`: rascunho do contrato, marcado como **não compilado**. Ideia:

   ```rattle
   #[total]
   pub fn ida_e_volta(nota: u8, passos: u8) -> u8
       requires { nota < 12 }
       requires { passos < 12 }
       ensures { result ≡ nota }
   {
       desce(sobe(nota, passos), passos)
   }
   ```

4. `rattle/compilar.sh`: confere Linux x86-64, AVX2, memória, `gcc` e Bazelisk, clona o commit fixo, gera o compilador com o `bootstrap.sh` oficial e compila `nucleo` e `prova/tom`. Em outra máquina, sai com uma mensagem clara e sem baixar nada.

### Pronto quando

| Conferência | Resultado exigido |
|---|---|
| `parse` e `playable` | 756 de 756 iguais, 0 diferenças |
| `isChord`, `transpose` e `arrange` | 0 diferenças em todas as combinações |
| `cargo test` e `cargo clippy -- -D warnings` | Saída 0 |
| Núcleo | Sem dependências, sem `unsafe`, sem `extern` |
| Erro proposital | A comparação falha nos dois casos e volta a passar |
| Página no Chrome | 10 músicas abertas, tom trocado, texto igual ao da referência, sem erro no console |
| Projeto original | Mesma impressão da fase 0 |
| Repositório novo | Nenhuma cifra nem gravação no Git, árvore limpa |

`./verificar.sh` executa tudo e imprime essa tabela com os números.

## Etapa 2, no Linux

Precisa de Linux x86-64 com AVX2, 32 GB de memória, 12 núcleos ou mais e cerca de 100 GB de disco. Pode ser uma máquina alugada, desligada no fim.

1. Rodar `rattle/compilar.sh` para gerar o compilador oficial. Guardar o executável e o SHA-256 para não repetir.
2. Compilar `nucleo` sem provas e comparar a saída com a referência do Mac.
3. Compilar `nucleo` com provas. No dialeto Rust isso mostra que o programa é seguro com a memória, não que o resultado está certo. Funções que o compilador não conseguir provar ficam listadas.
4. Provar `ida_e_volta` em `prova/tom`.
5. Registrar o que passou, o que não passou e o tempo de cada passo.

## Riscos

| Risco | Resposta |
|---|---|
| A leitura da cifra tem muitas regras miúdas | Comparar com as 756 cifras a cada função, não só no fim |
| O núcleo passa no Rust e falha na Rattle | Usar o subconjunto mais simples possível e conferir os métodos na fase 6 |
| A Rattle muda | Commit fixo |
| O app atual muda no meio do caminho | O SHA-256 dos módulos acusa. Gerar a referência de novo |
| Falta o Linux | A etapa 1 se sustenta sozinha e já entrega um app que abre |

## Prompt 1, etapa 1

Abra uma conversa nova na pasta `/Users/leonamnagel/Documents`, em modo automático, e cole:

```text
/goal Etapa 1 do plano "Cifras Note em Rattle" concluída neste Mac, com a prova na conversa. Leia primeiro, inteiro: /Users/leonamnagel/Documents/Cifras Note/docs/plano-rattle.md. Siga as fases 0 a 6 na ordem, sem me perguntar o que o plano já decide. Responda em português.

ESTÁ PRONTO quando a última resposta mostrar a saída real de ./verificar.sh, rodado do zero em /Users/leonamnagel/Documents/cifras-note-rattle, com código de saída 0 e estes itens:
1. parse e playable: 756 de 756 cifras iguais ao JavaScript atual, 0 diferenças.
2. isChord, transpose e arrange: 0 diferenças, com o total de combinações comparadas.
3. cargo test e cargo clippy -- -D warnings com saída 0.
4. nucleo/ sem dependências externas, sem unsafe e sem extern.
5. Erro proposital no tom e na leitura: a comparação falhou nos dois casos e voltou a passar depois de desfeito.
6. Página em http://127.0.0.1:4185/ testada no Chrome: 10 músicas abertas, tom trocado, texto igual ao da referência, nenhum erro no console. Mostre também uma captura de tela.
7. Projeto original com a mesma impressão da fase 0.
8. git status limpo no repositório novo e nenhuma cifra ou gravação versionada.
9. rattle/compatibilidade.md, rattle/compilar.sh e prova/tom/ escritos, com o aviso de que ainda não foram compilados em Rattle.

AUTORIZO: instalar o Rust pelo rustup oficial (https://sh.rustup.rs) com --no-modify-path, clippy e o alvo wasm32-unknown-unknown; clonar https://github.com/anthropics/rattle em pasta temporária, só para leitura; criar o repositório novo e fazer commits locais nele, um por fase.

NÃO PODE:
- Alterar, mover, apagar ou commitar qualquer coisa em "/Users/leonamnagel/Documents/Cifras Note". Só leitura.
- Criar repositório no GitHub, fazer push ou publicar.
- Baixar ou executar compiladores Rattle de terceiros, ou usar dependências externas no núcleo.
- Copiar cifras ou gravações para o repositório novo.
- Mudar a referência, pular cifras ou afrouxar a comparação para passar. Se o JavaScript parecer errado, copie o comportamento e anote no README.
- Dizer que algo foi provado ou compilado em Rattle. Nesta etapa é Rust preparado para Rattle.
- Usar a porta 4184, encerrar processos que você não iniciou, tocar som ou usar o microfone.

COMO TRABALHAR: compare com a referência depois de cada função portada, não só no fim. Nos testes de navegador, use o Playwright de NODE_PATH=/Users/leonamnagel/node_modules com channel "chrome" e termine com process.exit, porque browser.close() trava neste Mac. Não use travessão nos textos.

PARE ANTES se: faltar app/parser.js, app/harmony.js ou cifras/ no projeto original; a instalação do Rust falhar duas vezes; ou passarem 40 turnos. Nesses casos, mostre o que passou, o que falta e o motivo, sem declarar pronto.

NO FIM, resuma em poucas linhas: como abrir, o que foi conferido com números, o que ficou fora e o que falta para virar Rattle de verdade.
```

## Prompt 2, etapa 2

Só depois da etapa 1, numa conversa que rode dentro do Linux, com o repositório novo já copiado para lá:

```text
/goal Etapa 2 do plano "Cifras Note em Rattle" concluída neste Linux, com a prova na conversa. Leia rattle/, prova/ e README.md deste repositório e https://github.com/anthropics/rattle no commit 3237c1496bb7566637d2bacf51c67d8c984d4e56, com as skills rattle e antt de lá. Responda em português.

ESTÁ PRONTO quando a conversa mostrar a saída real de:
1. rattle/compilar.sh com saída 0, incluindo a linha do bootstrap oficial que diz que os estágios 4 e 5 são iguais e o SHA-256 do compilador.
2. nucleo compilado pela Rattle sem provas, com 0 diferenças em relação à referência gerada no Mac.
3. bazel build de prova/tom com saída 0, com o contrato ida_e_volta provado para toda nota e todo passo menores que 12, sem axiomas, sem proved = False e sem unproved.
4. O resultado do nucleo com provas: o que foi aceito e a lista exata do que o compilador não conseguiu provar. Este item não precisa passar inteiro, precisa ser verdadeiro.
5. README.md atualizado com esses resultados e o tempo de cada passo, em commit local.

AUTORIZO instalar gcc, rustup e Bazelisk de fontes oficiais nesta máquina e compilar o repositório oficial da Rattle.

NÃO PODE: usar compiladores Rattle de terceiros; enfraquecer o contrato; mudar a referência; publicar ou fazer push; chamar de provado o que só compilou.

PARE ANTES se a máquina não tiver x86-64, AVX2 ou 32 GB de memória, se o bootstrap falhar duas vezes pelo mesmo motivo ou se passarem 60 turnos. Diga o que passou, o que falta e por quê.
```
