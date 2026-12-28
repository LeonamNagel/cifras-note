const {chromium} = require('playwright')
const {mkdir, lstat, readFile, writeFile} = require('node:fs/promises')
const {createHash} = require('node:crypto')
const {spawnSync} = require('node:child_process')
const {homedir} = require('node:os')
const {join} = require('node:path')

const downloads = join(homedir(), 'Downloads')
const pasta = join(__dirname, '..', 'originais')

const acervo = join(__dirname, '..', 'cifras')

async function existente(caminho) {
  try {
    const info = await lstat(caminho)
    if (!info.isFile()) throw new Error('Destino não é arquivo regular: ' + caminho)
    return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await readFile(caminho))
  } catch (erro) {
    if (erro.code === 'ENOENT') return null
    throw erro
  }
}

function validar(texto, {parse,isChord}) {
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFD]|Ã[\x80-\xbf]|â€/.test(texto))
    throw new Error('Caracteres corrompidos no TXT')
  if (/<(?:!doctype|html|script|body|head|pre|div)\b|^\s*(?:access denied|captcha|forbidden|404 not found)\b/im.test(texto))
    throw new Error('HTML ou página de erro no lugar da cifra')
  const secoes = parse(texto)
  let acordes = 0, palavras = 0
  for (const secao of secoes) {
    for (const linha of [secao.chords || '', ...secao.lines]) {
      const tokens = linha.trim().split(/\s+/)
      if (tokens.every(isChord)) acordes += tokens.length
      else {
        const letra = linha.replace(/\[([^\]]+)\]/g, (_,c) => {
          if (isChord(c)) acordes++
          return ''
        })
        palavras += letra.match(/\p{L}{3,}/gu)?.length || 0
      }
    }
  }
  if (texto.length < 400 || acordes < 8 || palavras < 8)
    throw new Error('Cifra curta ou incompleta para importação automática')
}

const hash = texto => createHash('sha256').update(texto).digest('hex')

function afinacaoFonte(value){
  if(!value || /^(padrão|E A D G B E)$/i.test(value))return {}
  if(/^(1\/2|meio) tom abaixo$/i.test(value))return {tuning:-1}
  if(/^1 tom abaixo$/i.test(value))return {tuning:-2}
  if(/^1 tom e (1\/2|meio) abaixo$/i.test(value))return {tuning:-3}
  return {specialTuning:value}
}

async function verificarRegistro(caminho,texto) {
  const registro = await existente(caminho+'.json')
  if (registro === null) return null
  const {sha256,url,tom,capo,afinacao,data} = JSON.parse(registro)
  if (!url?.startsWith(origem) || sha256 !== hash(texto))
    throw new Error('Origem ou hash divergente do registro de download')
  return {url,tom,capo,afinacao,data}
}

// Atestar a igualdade das cópias antigas não prova que o site estava completo.
async function conferirOrigem(nome, song, original=pasta, local=acervo) {
  const checks = {utf8:'PENDENTE',copy:'PENDENTE',download:'PENDENTE'}
  const issues = []
  const resultado = {checks,issues}
  function falha(check,detail,severity='error') {
    checks[check] = severity === 'error' ? 'ERRO' : 'REVISÃO'
    issues.push({code:'origin.'+check,detail,severity})
  }
  let etapa='utf8'
  try {
    if (!/^[a-z0-9_-]+\.txt$/i.test(nome)) throw new Error('Nome inválido')
    const texto = await existente(join(local,nome))
    if (texto === null) throw new Error('Arquivo do app ausente')
    if (texto.includes('�')) throw new Error('Caractere substituído no arquivo')
    checks.utf8 = 'OK'
    resultado.sha256 = hash(texto)
    etapa='copy'
    const caminho = join(original,nome)
    const copia = await existente(caminho)
    if (copia === null) falha('copy','Original ausente em originais/','review')
    else if (copia !== texto) falha('copy','Cópia do app diferente do original. Verificar edição manual.','review')
    else checks.copy='OK'
    etapa='download'
    const registro = await verificarRegistro(caminho,copia ?? texto)
    if (registro !== null) {
      const {url,tom,capo,afinacao} = registro
      resultado.provenance = registro
      checks.download='OK'
      const key = tom?.match(/^[A-G][b#]?m?(?=\s|$)/)?.[0]
      const shape = tom?.match(/forma de ([A-G][b#]?m?)/i)?.[1]
      // O prefixo marca versões sem o rótulo de simplificada no site.
      const version = song?.variant?.replace(/^simplificada--/,'')
      const address = song && principal(song)
      const correct = !song || (version && version!=='main'
        ? [address+version+'.html',address+version+'/'].includes(url)
        : url===address || !!outras[song.slug] && url===address+outras[song.slug]+'.html')
      const {tuning=0,specialTuning} = afinacaoFonte(afinacao)
      if (song && (!correct || key !== song.key || shape && shape !== song.shape ||
          specialTuning !== (song.specialTuning||undefined) || tuning !== (song.tuning||0) || (capo ? Number.parseInt(capo,10) : 0) !== (song.capo || 0)))
        falha('download','Verifique endereço, tom, forma, afinação e capotraste contra o catálogo','review')
    }
  } catch (erro) {
    falha(etapa,erro.message)
  }
  return resultado
}

// Músicas cuja versão principal no site é só tablatura. O app usa outra como principal.
const outras = require('./luau-versoes.json')
const limite = 3
const origem = 'https://www.cifraclub.com.br/'
const principal = musica => origem + musica.slug + '/'

async function abrir(pagina, musica, url) {
  const resposta = await pagina.goto(url, {waitUntil: 'domcontentloaded'})
  const titulo = (await pagina.title()).toLowerCase()
  if (resposta?.status() !== 200 || pagina.url() !== url ||
      (musica.name && !titulo.startsWith(musica.name.toLowerCase()+' ')) ||
      !titulo.endsWith(' - ' + musica.artist.toLowerCase() + ' - cifra club')) {
    throw new Error('Página inesperada ou acesso negado. HTTP ' + resposta?.status() + ' ' + titulo)
  }
  if (!musica.name) musica.name = (await pagina.title()).slice(0,-(' - '+musica.artist+' - Cifra Club').length)
  const ativa = pagina.locator('[data-active=true] button[title]').first()
  const rotulo = await ativa.getAttribute('title', {timeout:5000})
  if (url === principal(musica) ? rotulo !== 'Principal' : !simplificada(rotulo)) {
    throw new Error('Versão inesperada: ' + rotulo)
  }
}

function simplificada(rotulo) {
  return /^(?:versão\s+)?(?:simplificad[ao]|fácil)\b/i.test(rotulo.trim())
}

// Exija duas leituras iguais do bloco. Uma renderização ainda crescendo
// pode completar a cifra. Um ciclo A/B/A nunca é aceito como estável.
async function lerBloco(pagina, parser) {
  const bloco = pagina.locator('pre')
  await bloco.waitFor({state:'visible', timeout:10000})
  const vistos = new Set()
  let anterior
  for (let tentativa=0; tentativa<3; tentativa++) {
    if (tentativa) await pagina.waitForTimeout(250)
    const texto = (await bloco.textContent()).replace(/[\u200b\ufeff]/g, '')
    if (texto === anterior) {
      validar(texto, parser)
      return texto
    }
    if (vistos.has(texto)) throw new Error('Ciclo na renderização da cifra')
    vistos.add(texto)
    anterior = texto
  }
  throw new Error('Cifra instável após três leituras')
}

// O app mostra só letra e acordes. Uma cifra que depende da tablatura passa
// na validação, mas chega vazia à tela.
function tocavel(texto, {playable}) {
  const linhas = playable(texto).flatMap(s => s.lines)
  const acordes = linhas.filter(l => /\[[A-G]/.test(l)).length
  const letra = linhas.filter(l => (l.replace(/\[[^\]]+\]/g,'').match(/\p{L}{2,}/gu)?.length || 0) >= 2).length
  return acordes >= 8 && letra >= 10 && acordes >= letra*.2
}

function metadados(body) {
  const tom = body.match(/Tom:\s*([^\n]+)/)?.[1]?.trim()
  const capo = body.match(/Capotraste:\s*(\d+[^\n]*)/)?.[1]?.trim()
  const afinacao = body.match(/Afinação:\s*([^\n]+)/)?.[1]?.trim()
  return {tom,capo,afinacao}
}
async function extrair(pagina, musica, parser) {
  const texto = await lerBloco(pagina,parser)
  const info = metadados(await pagina.innerText('body'))
  console.log('Tom', musica.slug, info.tom, info.capo || '',info.afinacao || '')
  const registro = {url:pagina.url(),name:musica.name,artist:musica.artist,...info,
    data:new Date().toISOString(),sha256:hash(texto)}
  return {texto,registro}
}

async function guardar(nome, texto, novo, registro) {
  const destino = join(pasta,nome)
  if (novo) {
    if (await existente(destino+'.json') !== null)
      throw new Error('Registro de download existente sem o TXT original, preservado: '+nome)
    await writeFile(destino, texto, {encoding:'utf8', flag:'wx'})
    if (registro) await writeFile(destino+'.json', JSON.stringify(registro)+'\n', {flag:'wx'})
  } else await verificarRegistro(destino,texto)
  const local = join(acervo, nome)
  const copia = await existente(local)
  if (copia === null) await writeFile(local, texto, {encoding:'utf8', flag:'wx'})
  else if (copia !== texto) throw new Error('Cópia do app diferente, preservada em ' + local)
}

async function versoes(pagina, musica) {
  // O menu curto pode mostrar só a primeira simplificada. Abra a lista
  // completa pelo botão Mais quando disponível e aguarde o carregamento.
  const menu = pagina.locator('ul').filter({has:pagina.locator('button[title="Principal"]')}).first()
  const mais = menu.getByText('Mais', {exact:true})
  const lista = pagina.getByText('Criar minha versão', {exact:true}).first()
  if (await mais.count()) {
    for (let tentativa=0; tentativa<3; tentativa++) {
      if(tentativa===2)await pagina.waitForLoadState('load',{timeout:10000}).catch(()=>{})
      for (const aviso of ['Agora não','Dispensar']) {
        const fechar = pagina.locator('#modal-root').getByText(aviso, {exact:true}).first()
        if (await fechar.isVisible()) await fechar.click({timeout:500}).catch(()=>{})
      }
      if (!(await pagina.getByText('Filtros de versões da música',{exact:true}).count())) {
        await mais.click({timeout:800}).catch(()=>{})
      }
      if (await lista.waitFor({state:'visible',timeout:tentativa===2?3000:750}).then(()=>true,()=>false)) break
    }
    if (!(await lista.isVisible())) console.warn('Apenas menu principal', musica.slug)
  }
  const links = await pagina.locator('a[href]').evaluateAll(as => as.map(a => [a.href,a.innerText.split('\n')[0]]))
  const base = principal(musica)
  const urls = links.filter(([url,titulo]) => simplificada(titulo) && url.startsWith(base) &&
    /^[a-z0-9_-]+(?:\.html|\/)$/i.test(url.slice(base.length))).map(([url])=>url)
  return [...new Set(urls)]
}

async function baixarVersoes(pagina, musica, urls, nome, original, parser) {
  const vistos = new Set([original.trim()])
  for (const url of urls) {
    if (vistos.size - 1 >= limite) break
    try {
      // O endereço identifica a versão mesmo se a ordem do menu mudar.
      const codigo = url.slice(principal(musica).length).replace(/\.html$|\/$/,'')
      const sufixo = /^simplificada(?:-\d+)?$/.test(codigo) ? codigo : 'simplificada--' + codigo
      const arquivo = nome.replace('.txt', '--' + sufixo + '.txt')
      let cifra = await existente(join(pasta, arquivo))
      let registro
      const nova = cifra === null
      if (nova) {
        await abrir(pagina, musica, url)
        const dados = await extrair(pagina,musica,parser)
        cifra = dados.texto
        registro = dados.registro
      }
      validar(cifra, parser)
      if (vistos.has(cifra.trim())) {
        console.log('Duplicada', url)
        continue
      }
      await guardar(arquivo, cifra, nova, registro)
      vistos.add(cifra.trim())
      console.log(nova ? 'Baixada' : 'Existente', arquivo, url)
    } catch (erro) {
      console.error(url, erro.message)
      process.exitCode = 1
    }
  }
  return vistos.size - 1
}

function auditar() {
  const execucao = spawnSync(process.execPath,['audit.cjs'],{cwd:__dirname,stdio:'inherit'})
  if (execucao.error) throw execucao.error
  if (execucao.signal) throw new Error('Auditoria interrompida por '+execucao.signal)
  if (!process.exitCode) process.exitCode = execucao.status
}

async function main() {
  const flags = ['--validate','--visual-test','--repair','--audit-all']
  if (process.argv.slice(2).some(arg=>flags.includes(arg))) {
    if (process.argv.length !== 3) throw new Error('Use uma opção de auditoria por vez, sem downloads')
    return auditar()
  }
  const {songs} = await import('../app/songs.js')
  const {repertorio} = await import('../app/repertorio.js')
  const catalogo = [...songs, ...repertorio]
  const parser = await import('../app/parser.js')
  await mkdir(pasta, {recursive:true})
  if (!(await lstat(pasta)).isDirectory()) throw new Error('Confira a pasta ' + pasta)
  await mkdir(acervo, {recursive:true})
  if (!(await lstat(acervo)).isDirectory()) throw new Error('Confira a pasta ' + acervo)
  const procurar = process.argv.includes('--simplificadas')
  const filtro = process.argv.slice(2).filter(arg => arg !== '--simplificadas')
  if (filtro.some(slug => !catalogo.some(m => m.slug === slug))) throw new Error('Use artista/musica conforme o catálogo')
  const selecionadas = filtro.length ? catalogo.filter(m => filtro.includes(m.slug)) : catalogo
  let browser, pagina, total = 0, extras = 0, comVersoes = 0
  try {
    for (const musica of selecionadas) {
      try {
        const nome = musica.slug.replace('/', '--') + '.txt'
        if (!/^[a-z0-9-]+\.txt$/.test(nome)) throw new Error('Nome inválido')
        const destino = join(pasta, nome)
        let texto = await existente(destino)
        let registro
        const novo = texto === null
        if (novo && musica.slug === 'armandinho/desenho-de-deus') {
          const anterior = await existente(join(downloads, 'desenho-de-deus.txt'))
          if (anterior?.includes('[Tab - Solo Final]') && anterior.includes('A7M')) {
            validar(anterior, parser)
            texto = anterior
          }
        }
        if (texto === null || procurar) {
          browser ??= await chromium.launch({channel:'chrome', headless:false})
          pagina ??= await browser.newPage()
          await abrir(pagina, musica, principal(musica))
          if (texto === null) ({texto,registro} = await extrair(pagina,musica,parser))
        }
        validar(texto, parser)
        await guardar(nome, texto, novo, registro)
        console.log(novo ? 'Salvo' : 'Preservado', nome)
        total++
        if (!procurar) continue
        const urls = await versoes(pagina, musica)
        if (urls.length) comVersoes++
        extras += await baixarVersoes(pagina, musica, urls, nome, texto, parser)
      } catch (erro) {
        console.error(musica.slug, erro.message)
        process.exitCode = 1
      }
    }
  } finally {
    await browser?.close()
  }
  console.log(total + '/' + selecionadas.length, pasta)
  if (procurar) console.log(comVersoes, 'com links de simplificadas,', extras, 'versões disponíveis')
  auditar()
}

module.exports = {afinacaoFonte,validar,tocavel,lerBloco,conferirOrigem,metadados,abrir,extrair,guardar,versoes,
  baixarVersoes,principal,existente,pasta,acervo,auditar}

if (require.main === module) main().catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})
