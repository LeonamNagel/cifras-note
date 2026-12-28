const {test} = require('node:test')
const assert = require('node:assert/strict')
const {join} = require('node:path')
const {tmpdir} = require('node:os')
const {mkdtemp,writeFile,readFile,rm,mkdir,copyFile} = require('node:fs/promises')
const {spawnSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const {validar,lerBloco,conferirOrigem} = require('../ferramentas/baixar-repertorio.cjs')
const texto = '[Intro] G D C G\n\n'+' G         D\nA folha descobriu outro lugar\n'.repeat(16)

async function sandbox(t) {
  const dir = await mkdtemp(join(tmpdir(),'cifras-download-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  return dir
}

test('rejeita HTML, erros de codificação e rótulos confundidos com acordes',async()=>{
  const parser = await import('../app/parser.js')
  validar(texto,parser)
  for (const lixo of ['<html>','Access denied','\uFFFD','\x00','coraÃ§ão'])
    assert.throws(()=>validar(lixo+'\n'+texto,parser))
  assert.throws(()=>validar('[Atenção] frase sem acordes\n'.repeat(30),parser))
  assert.throws(()=>validar('Am7 D7 G7M\n'.repeat(60),parser))
})

test('bloco incompleto pode estabilizar, ciclo e crescimento contínuo falham',async()=>{
  const parser = await import('../app/parser.js')
  const ler = (...amostras)=>lerBloco({
    locator:()=>({waitFor(){},textContent:()=>amostras.shift()}),
    waitForTimeout(){}
  },parser)
  assert.equal(await ler('início',texto, texto),texto)
  await assert.rejects(ler(texto,'meio',texto),/Ciclo/)
  await assert.rejects(ler('a','b','c'),/instável/)
})

test('confere original e metadados sem regravar edição local',async t=>{
  const dir = await sandbox(t)
  const nome='grupo--teste.txt', app=join(dir,'app')
  await mkdir(app)
  const original=join(dir,nome), copia=join(app,nome)
  const conferir = ()=>conferirOrigem(nome,{slug:'grupo/teste',key:'G'},dir,app)
  await writeFile(original,texto)
  await writeFile(copia,texto)
  assert.equal((await conferir()).checks.download,'PENDENTE')
  const registro={sha256:createHash('sha256').update(texto).digest('hex'),tom:'G',
    url:'https://www.cifraclub.com.br/grupo/teste/'}
  await writeFile(original+'.json',JSON.stringify(registro))
  assert.deepEqual((await conferir()).checks,{utf8:'OK',copy:'OK',download:'OK'})
  await writeFile(original+'.json',JSON.stringify({...registro,capo:'2ª casa'}))
  assert.equal((await conferir()).checks.download,'REVISÃO')
  await writeFile(copia,'minha versão')
  assert.equal((await conferir()).checks.copy,'REVISÃO')
  assert.equal(await readFile(copia,'utf8'),'minha versão')
  await writeFile(original,texto+'!')
  assert.equal((await conferir()).checks.download,'ERRO')
  await writeFile(copia,Buffer.from([255]))
  assert.equal((await conferir()).checks.utf8,'ERRO')
})

test('CLI propaga o código de revisão e não sobrescreve diferenças manuais',async t=>{
  const dir = await sandbox(t)
  const arquivos=['ferramentas/baixar-repertorio.cjs','ferramentas/luau-versoes.json','app/parser.js','app/songs.js','app/repertorio.js','app/luau-catalogo.js']
  for (const nova of ['ferramentas','app']) await mkdir(join(dir,nova))
  for (const arquivo of arquivos) await copyFile(join(__dirname,'..',arquivo),join(dir,arquivo))
  await writeFile(join(dir,'ferramentas','audit.cjs'),"process.exitCode=2")
  const run = arg=>spawnSync(process.execPath,['ferramentas/baixar-repertorio.cjs',arg],{
    cwd:dir,encoding:'utf8',env:{...process.env,HOME:dir,NODE_PATH:require.resolve.paths('playwright').join(':')}
  })
  for (const flag of ['--validate','--visual-test','--repair','--audit-all']) {
    const out = run(flag)
    assert.equal(out.status,2,out.stderr)
  }
  const pasta=join(dir,'originais'), nome='armandinho--analua.txt'
  await mkdir(pasta,{recursive:true})
  await writeFile(join(pasta,nome),texto)
  const out = run('armandinho/analua')
  assert.equal(out.status,2,out.stderr)
  const copia=join(dir,'cifras',nome)
  assert.equal(await readFile(copia,'utf8'),texto)
  await writeFile(copia,'edição manual')
  assert.equal(run('armandinho/analua').status,1)
  assert.equal(await readFile(copia,'utf8'),'edição manual')
  assert.equal(await readFile(join(pasta,nome),'utf8'),texto)
})
test('lê afinação e capo mesmo com informações entre os campos',()=>{
  const {metadados}=require('../ferramentas/baixar-repertorio.cjs')
  assert.deepEqual(metadados('Tom: Gm (com forma de F#m)\nAfinação: 1/2 tom abaixo\nCapotraste: 2ª casa'),{
    tom:'Gm (com forma de F#m)',afinacao:'1/2 tom abaixo',capo:'2ª casa'
  })
})

test('Lote do luau preserva tom real, forma, capotraste e afinação da fonte',()=>{
  const {metadata,selection}=require('../ferramentas/baixar-luau.cjs')
  assert.equal(new Set(selection.map(s=>s.slug)).size,selection.length)
  assert.deepEqual(metadata({tom:'F# (forma de G)',afinacao:'1/2 tom abaixo'}),{key:'F#',shape:'G',tuning:-1})
  assert.deepEqual(metadata({tom:'F#m (forma de Em)',capo:'2ª casa'}),{key:'F#m',shape:'Em',capo:2})
  assert.deepEqual(metadata({tom:'G',afinacao:'DADGAD'}),{key:'G',specialTuning:'DADGAD'})
  assert.deepEqual(metadata({tom:'Dm (com forma de Em)',afinacao:'1 tom abaixo'}),{key:'Dm',shape:'Em',tuning:-2})
  assert.deepEqual(metadata({tom:'Bbm (com forma de C#m)',afinacao:'1 tom e 1/2 abaixo'}),{key:'Bbm',shape:'C#m',tuning:-3})
  assert.throws(()=>metadata({tom:'?'}),/Tom/)
  assert.throws(()=>metadata({tom:'Db',capo:'?'}),/Capotraste/)
})
