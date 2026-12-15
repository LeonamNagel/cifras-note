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

async function baixar(pagina, musica) {
  const url = 'https://www.cifraclub.com.br/' + musica.slug + '/'
  const resposta = await pagina.goto(url, {waitUntil: 'domcontentloaded'})
  const titulo = (await pagina.title()).toLowerCase()
  if (resposta?.status() !== 200 || pagina.url() !== url ||
      !titulo.startsWith(musica.name.toLowerCase()) ||
      !titulo.includes(musica.artist.toLowerCase() + ' - cifra club')) {
    throw new Error('Página inesperada ou acesso negado. HTTP ' + resposta?.status() + ' ' + titulo)
  }
  const tom = (await pagina.innerText('body')).match(/Tom:\s*([^\n]+)(?:\n+Capotraste:\s*([^\n]+))?/)
  console.log('Tom', musica.slug, tom?.[1], tom?.[2] || '')
  const bloco = pagina.locator('pre')
  await bloco.waitFor({state:'visible', timeout:10000})
  // O site renderiza por trechos. textContent inclui também as linhas fora da tela.
  return (await bloco.textContent()).replace(/[\u200b\ufeff]/g, '')
}

async function main() {
  const {songs} = await import('./songs.js')
  const {repertorio} = await import('./repertorio.js')
  songs.push(...repertorio)
  const {parse} = await import('./parser.js')
  await mkdir(pasta, {recursive:true})
  if (!(await lstat(pasta)).isDirectory()) throw new Error('Confira a pasta ' + pasta)
  await mkdir(acervo, {recursive:true})
  if (!(await lstat(acervo)).isDirectory()) throw new Error('Confira a pasta ' + acervo)
  let browser, pagina, total = 0
  try {
    for (const musica of songs) {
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
        if (texto === null) {
          browser ??= await chromium.launch({channel:'chrome', headless:false})
          pagina ??= await browser.newPage()
          texto = await baixar(pagina, musica)
        }
        validar(texto, parse)
        if (novo) await writeFile(destino, texto, {encoding:'utf8', flag:'wx'})
        const local = join(acervo, nome)
        const copia = await existente(local)
        if (copia === null) await writeFile(local, texto, {encoding:'utf8', flag:'wx'})
        else if (copia !== texto) throw new Error('Cópia do app diferente, preservada em ' + local)
        console.log(novo ? 'Salvo' : 'Preservado', nome)
        total++
      } catch (erro) {
        console.error(musica.slug, erro.message)
        process.exitCode = 1
      }
    }
  } finally {
    await browser?.close()
  }
  console.log(total + '/' + songs.length, pasta)
}

main().catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})
