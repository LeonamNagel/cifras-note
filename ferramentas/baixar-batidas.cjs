// Baixa as batidas sugeridas e o endereço do vídeo no YouTube das músicas que já estão em cifras/.
//   node ferramentas/baixar-batidas.cjs --contar       só mostra o que falta
//   node ferramentas/baixar-batidas.cjs --limite 20    baixa as próximas 20 páginas
//   node ferramentas/baixar-batidas.cjs --tudo         baixa tudo que falta
//   node ferramentas/baixar-batidas.cjs artista/musica baixa uma música e suas versões
// Pode parar e continuar: cada página pronta vira um arquivo em batidas/, mesmo
// quando não tem batida. Se o site recusar o acesso, para na hora.
const {mkdir,readdir,readFile,rename,writeFile} = require('node:fs/promises')
const {join} = require('node:path')

const raiz = join(__dirname,'..')
const pasta = join(raiz,'batidas')
const origem = 'https://www.cifraclub.com.br/'
const outras = require('./luau-versoes.json')
const pausa = 1500
const esperar = ms => new Promise(r => setTimeout(r,ms))
const ler = arquivo => readFile(arquivo,'utf8').then(JSON.parse,erro => {
  if (erro.code === 'ENOENT') return null
  throw erro
})

// O registro do download guarda o endereço. Sem ele, o nome do arquivo basta.
function endereco(nome, registro) {
  if (registro?.url) return registro.url
  const [artista,musica,...versao] = nome.split('--')
  const base = origem+artista+'/'+musica+'/'
  if (!versao.length) return base+(outras[artista+'/'+musica] ? outras[artista+'/'+musica]+'.html' : '')
  return base+(versao[1] || versao[0])+'.html'
}

// O clipe fica nos dados da versão aberta. A videoaula vem em outro bloco e não serve.
function video(html) {
  return html.replace(/\\"/g,'"').match(/"listAppearances":\d+[^{}]*?"youtubeID":"([\w-]{11})"/)?.[1] || null
}

// Roda dentro da página. Uma batida por bloco, com os tempos na ordem.
function extrair() {
  const blocos = [...document.querySelectorAll('.strummings')].flatMap(e =>
    [...e.children].filter(filho => filho.querySelector('[data-time]')))
  return blocos.map(bloco => ({
    nome:(bloco.querySelector('button p')?.textContent || '').trim().replace(/^\[|\]$/g,''),
    bpm:Number(bloco.textContent.match(/(\d+)\s*bpm/i)?.[1]) || null,
    passos:[...bloco.querySelectorAll('[data-time]')].map(e => {
      const passo = e.parentElement
      return {tempo:e.dataset.time,tipo:Number(passo.querySelector('[data-type]')?.dataset.type),
        texto:(passo.title || '').replace(/^Tempo \d+:\s*/,'')}
    })
  }))
}

function validar(batidas, blocos) {
  if (blocos && !batidas.length) throw new Error('A página mostra batida, mas o formato mudou')
  for (const b of batidas) {
    if (b.passos.length < 2 || b.passos.some(p => !Number.isInteger(p.tipo) || !p.tempo))
      throw new Error('Batida incompleta: '+JSON.stringify(b).slice(0,200))
  }
  return batidas
}

class Recusado extends Error {}
async function baixar(pagina, url) {
  const resposta = await pagina.goto(url,{waitUntil:'domcontentloaded',timeout:30000})
  const status = resposta?.status()
  if ([401,403,429,503].includes(status) || /access denied/i.test(await pagina.title()))
    throw new Recusado('O site recusou o acesso. HTTP '+status)
  if (status !== 200) throw new Error('HTTP '+status)
  if (pagina.url() !== url) throw new Error('A página mudou para '+pagina.url())
  await pagina.locator('pre').first().waitFor({state:'visible',timeout:15000})
  // Quem tem batida abre com um espaço reservado, e a batida chega depois.
  // Sem o espaço, a música não tem. Com ele, espere a batida ou dê erro.
  const html = (await resposta.text()).replace(/<style[\s\S]*?<\/style>/g,'')
  const sinal = pagina.locator('[data-strumming-skeleton], .strummings')
  if (!(await sinal.count()) && !/data-strumming-skeleton="/.test(html)) await pagina.waitForTimeout(800)
  if (await sinal.count() || /data-strumming-skeleton="/.test(html))
    await pagina.locator('.strummings [data-time]').first().waitFor({state:'attached',timeout:20000})
  return {video:video(html),batidas:validar(await pagina.evaluate(extrair),await pagina.locator('.strummings').count())}
}

async function lista() {
  const {alternatives} = await import('../app/alternatives.js')
  // As versões adaptadas aqui não têm página no site.
  const nomes = (await readdir(join(raiz,'cifras'))).filter(f => f.endsWith('.txt')).map(f => f.slice(0,-4))
    .filter(nome => !alternatives[nome.replace('--','/').replace('--','/')]?.adaptada)
  // As principais primeiro, porque valem para mais gente.
  nomes.sort((a,b) => a.split('--').length-b.split('--').length || a.localeCompare(b))
  return Promise.all(nomes.map(async nome => ({nome,
    url:endereco(nome,await ler(join(raiz,'originais',nome+'.txt.json'))),
    pronta:await ler(join(pasta,nome+'.json'))})))
}

async function main() {
  const args = process.argv.slice(2)
  await mkdir(pasta,{recursive:true})
  const todas = await lista()
  let fila = todas.filter(m => m.pronta?.video === undefined)
  const prontas = todas.length-fila.length
  console.log(todas.length+' páginas, '+prontas+' prontas, '+
    todas.filter(m => m.pronta?.batidas.length).length+' com batida, '+
    todas.filter(m => m.pronta?.video).length+' com vídeo, '+fila.length+' faltam')
  if (!args.length || args.includes('--contar')) return
  if (args[0] === '--limite') {
    const limite = Number(args[1])
    if (!Number.isInteger(limite) || limite < 1) throw new Error('Use --limite e um número')
    fila = fila.slice(0,limite)
  } else if (args[0] !== '--tudo') {
    const pedidas = args.map(slug => slug.replace('/','--'))
    for (const p of pedidas) if (!todas.some(m => m.nome === p)) throw new Error('Não está em cifras/: '+p)
    fila = fila.filter(m => pedidas.some(p => m.nome === p || m.nome.startsWith(p+'--')))
  }
  if (!fila.length) return
  const {chromium} = require('playwright')
  const browser = await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio']})
  const inicio = Date.now()
  let feitas = 0, com = 0, seguidas = 0
  const falhas = []
  try {
    const pagina = await browser.newPage()
    for (const {nome,url} of fila) {
      try {
        const {video:clipe,batidas} = await baixar(pagina,url)
        const destino = join(pasta,nome+'.json')
        await writeFile(destino+'.parte',JSON.stringify({url,data:new Date().toISOString(),video:clipe,batidas})+'\n')
        await rename(destino+'.parte',destino)
        feitas++
        seguidas = 0
        if (batidas.length) com++
        console.log(feitas+'/'+fila.length,nome,batidas.map(b => b.nome+' '+(b.bpm || '?')+' bpm').join(' | ') || 'sem batida',clipe || 'sem vídeo')
      } catch (erro) {
        if (erro instanceof Recusado) throw erro
        falhas.push(nome)
        console.error('FALHOU',nome,erro.message.split('\n')[0])
        if (++seguidas === 5) throw new Error('Cinco falhas seguidas. Parei para você conferir.')
      }
      await esperar(pausa)
    }
  } finally {
    await browser.close()
    console.log(feitas+' baixadas, '+com+' com batida, '+falhas.length+' falhas, '+
      ((Date.now()-inicio)/1000/Math.max(1,feitas+falhas.length)).toFixed(1)+' s por página')
    if (falhas.length) process.exitCode = 1
  }
}

module.exports = {endereco,validar,video}
if (require.main === module) main().catch(erro => {
  console.error(erro.message)
  process.exitCode = 1
})
