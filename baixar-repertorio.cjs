const {chromium} = require('playwright')
const {mkdir, lstat, readFile, writeFile} = require('node:fs/promises')
const {homedir} = require('node:os')
const {join} = require('node:path')

const downloads = join(homedir(), 'Downloads')
const pasta = join(downloads, 'cifras-note')

const acervo = join(__dirname, 'cifras')

async function existente(caminho) {
  try {
    const info = await lstat(caminho)
    if (!info.isFile()) throw new Error('Destino não é arquivo regular: ' + caminho)
    return await readFile(caminho, 'utf8')
  } catch (erro) {
    if (erro.code === 'ENOENT') return null
    throw erro
  }
}

function validar(texto, parse) {
  const secoes = parse(texto)
  const acordes = secoes.reduce((total, secao) => total +
    (secao.chords?.split(' ').length || 0) +
    (secao.lines.join(' ').match(/\[[A-G][^\]]*\]/g)?.length || 0), 0)
  if (texto.length < 500 || texto.includes('�') || acordes < 8 ||
      !secoes.some(s => s.lines.some(l => /[a-z]{3}/i.test(l)))) {
    throw new Error('Cifra inválida ou incompleta')
  }
}

const limite = 3
const origem = 'https://www.cifraclub.com.br/'
const principal = musica => origem + musica.slug + '/'

async function abrir(pagina, musica, url) {
  const resposta = await pagina.goto(url, {waitUntil: 'domcontentloaded'})
  const titulo = (await pagina.title()).toLowerCase()
  if (resposta?.status() !== 200 || pagina.url() !== url ||
      !titulo.startsWith(musica.name.toLowerCase()) ||
      !titulo.includes(musica.artist.toLowerCase() + ' - cifra club')) {
    throw new Error('Página inesperada ou acesso negado. HTTP ' + resposta?.status() + ' ' + titulo)
  }
  const ativa = pagina.locator('[data-active=true] button[title]').first()
  const rotulo = await ativa.getAttribute('title', {timeout:5000})
  if (url === principal(musica) ? rotulo !== 'Principal' : !simplificada(rotulo)) {
    throw new Error('Versão inesperada: ' + rotulo)
  }
}

function simplificada(rotulo) {
  return /^(?:versão\s+)?(?:simplificad[ao]|fácil)\b/i.test(rotulo.trim())
}

async function extrair(pagina, musica) {
  const tom = (await pagina.innerText('body')).match(/Tom:\s*([^\n]+)(?:\n+Capotraste:\s*([^\n]+))?/)
  console.log('Tom', musica.slug, tom?.[1], tom?.[2] || '')
  const bloco = pagina.locator('pre')
  await bloco.waitFor({state:'visible', timeout:10000})
  // O site renderiza por trechos. textContent inclui também as linhas fora da tela.
  return (await bloco.textContent()).replace(/[\u200b\ufeff]/g, '')
}

async function guardar(nome, texto, novo) {
  if (novo) await writeFile(join(pasta, nome), texto, {encoding:'utf8', flag:'wx'})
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
      for (const aviso of ['Agora não','Dispensar']) {
        const fechar = pagina.locator('#modal-root').getByText(aviso, {exact:true}).first()
        if (await fechar.isVisible()) await fechar.click({timeout:500}).catch(()=>{})
      }
      if (!(await pagina.getByText('Filtros de versões da música',{exact:true}).count())) {
        await mais.click({timeout:800}).catch(()=>{})
      }
      if (await lista.waitFor({state:'visible',timeout:750}).then(()=>true,()=>false)) break
    }
    if (!(await lista.isVisible())) console.warn('Apenas menu principal', musica.slug)
  }
  const links = await pagina.locator('a[href]').evaluateAll(as => as.map(a => [a.href,a.innerText.split('\n')[0]]))
  const base = principal(musica)
  const urls = links.filter(([url,titulo]) => simplificada(titulo) && url.startsWith(base) &&
    /^[a-z0-9_-]+(?:\.html|\/)$/i.test(url.slice(base.length))).map(([url])=>url)
  return [...new Set(urls)]
}

async function baixarVersoes(pagina, musica, urls, nome, original, parse) {
  const vistos = new Set([original.trim()])
  for (const url of urls) {
    if (vistos.size - 1 >= limite) break
    try {
      // O endereço identifica a versão mesmo se a ordem do menu mudar.
      const codigo = url.slice(principal(musica).length).replace(/\.html$|\/$/,'')
      const sufixo = /^simplificada(?:-\d+)?$/.test(codigo) ? codigo : 'simplificada--' + codigo
      const arquivo = nome.replace('.txt', '--' + sufixo + '.txt')
      let cifra = await existente(join(pasta, arquivo))
      const nova = cifra === null
      if (nova) {
        await abrir(pagina, musica, url)
        cifra = await extrair(pagina, musica)
      }
      validar(cifra, parse)
      if (vistos.has(cifra.trim())) {
        console.log('Duplicada', url)
        continue
      }
      await guardar(arquivo, cifra, nova)
      vistos.add(cifra.trim())
      console.log(nova ? 'Baixada' : 'Existente', arquivo, url)
    } catch (erro) {
      console.error(url, erro.message)
      process.exitCode = 1
    }
  }
  return vistos.size - 1
}

async function main() {
  const {songs} = await import('./songs.js')
  const {repertorio} = await import('./repertorio.js')
  const catalogo = [...songs, ...repertorio]
  const {parse} = await import('./parser.js')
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
        const novo = texto === null
        if (novo && musica.slug === 'armandinho/desenho-de-deus') {
          const anterior = await existente(join(downloads, 'desenho-de-deus.txt'))
          if (anterior?.includes('[Tab - Solo Final]') && anterior.includes('A7M')) {
            validar(anterior, parse)
            texto = anterior
          }
        }
        if (texto === null || procurar) {
          browser ??= await chromium.launch({channel:'chrome', headless:false})
          pagina ??= await browser.newPage()
          await abrir(pagina, musica, principal(musica))
          if (texto === null) texto = await extrair(pagina, musica)
        }
        validar(texto, parse)
        await guardar(nome, texto, novo)
        console.log(novo ? 'Salvo' : 'Preservado', nome)
        total++
        if (!procurar) continue
        const urls = await versoes(pagina, musica)
        if (urls.length) comVersoes++
        extras += await baixarVersoes(pagina, musica, urls, nome, texto, parse)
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
}

main().catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})
