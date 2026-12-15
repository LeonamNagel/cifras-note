const {chromium} = require('playwright')
const {writeFile} = require('node:fs/promises')
const {homedir} = require('node:os')
const {join} = require('node:path')

const url = 'https://www.cifraclub.com.br/armandinho/desenho-de-deus/'
const destino = join(homedir(), 'Downloads', 'desenho-de-deus.txt')

async function baixar() {
  const browser = await chromium.launch({channel: 'chrome', headless: false})
  try {
    const pagina = await browser.newPage()
    const resposta = await pagina.goto(url, {waitUntil: 'domcontentloaded'})
    if (resposta?.status() !== 200 || pagina.url() !== url ||
        !/^Desenho de Deus - Armandinho - Cifra Club$/i.test(await pagina.title())) {
      throw new Error('Página inesperada ou acesso negado. HTTP ' + resposta?.status())
    }

    // O navegador renderiza só parte das linhas por vez. O texto do <pre>
    // mantém as quebras e recuos originais, sem os saltos extras entre divs.
    const bloco = pagina.locator('pre')
    await bloco.waitFor({state: 'visible', timeout: 10000})
    const texto = (await bloco.textContent()).replace(/[\u200b\ufeff]/g, '')
    const secoes = texto.match(/^\[[^\]\n]+\]/gm) || []
    if (!texto.startsWith('[Intro]') || !secoes.includes('[Refrão]') ||
        !secoes.includes('[Segunda Parte]') || !secoes.includes('[Final]') ||
        !secoes.includes('[Tab - Solo Final]') || !/^ +A7M\r?$/m.test(texto) ||
        texto.includes('�') || texto.length < 2500) {
      throw new Error('Cifra incompleta ou formato diferente do esperado.')
    }
    return texto
  } finally {
    await browser.close()
  }
}

async function main() {
  const texto = await baixar()
  await writeFile(destino, texto, {encoding: 'utf8', flag: 'wx'})
  console.log('Cifra salva em', destino)
}

main().catch(erro => {
  console.error(erro.code === 'EEXIST' ? 'Arquivo já existe e foi preservado: ' + destino : erro.message)
  process.exitCode = 1
})
