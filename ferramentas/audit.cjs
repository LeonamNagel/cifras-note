const fs=require('node:fs')
const {homedir}=require('node:os')
const {basename,join}=require('node:path')
const {spawnSync}=require('node:child_process')
const raiz=join(__dirname,'..')
const {render}=require('./audit-report.cjs')
const {visual,screens}=require('./audit-browser.cjs')
const {conferirOrigem,validar}=require('./baixar-repertorio.cjs')

function classify(record){
  const has=level=>record.issues.some(x=>x.severity===level)
  if(has('error'))return 'REPROVADA TECNICAMENTE'
  if(has('review'))return 'NECESSITA REVISÃO MUSICAL'
  if(has('warning'))return 'APROVADA COM RESSALVAS'
  if(record.checks.vocal==='PENDENTE')return 'AGUARDANDO VALIDAÇÃO VOCAL'
  return record.corrections?.length?'CORRIGIDA E APROVADA':'APROVADA'
}
const key=r=>r.slug+':'+r.variant
const count=list=>{
  const totals={}
  for(const name of list)totals[name]=(totals[name]||0)+1
  return totals
}

async function analyze(){
  const {songs}=await import('../app/songs.js'),{repertorio}=await import('../app/repertorio.js')
  const {alternatives}=await import('../app/alternatives.js')
  const {fileFor,imported}=await import('../app/catalog.js')
  const {inspectSong,compareVersions}=await import('../app/quality.js')
  const parser=await import('../app/parser.js')
  const records=[],recommended={},names=new Set()
  for(const item of [...songs,...repertorio]){
    let main
    const extras=Object.keys(alternatives).filter(k=>k.startsWith(item.slug+'/'))
    for(const path of [item.slug,...extras]){
      const file=fileFor(path),name=basename(file)
      names.add(name)
      const variant=path===item.slug?'main':path.split('/').pop()
      const meta=variant==='main'?item:{...item,shape:null,capo:0,tuning:0,specialTuning:null,...alternatives[path]}
      const record={name:item.name,artist:item.artist,slug:item.slug,variant,file,key:meta.key,capo:meta.capo||0,tuning:meta.tuning,shape:meta.shape,
        ...await conferirOrigem(name,{...meta,variant})}
      records.push(record)
      if(record.checks.utf8!=='OK')continue
      try{
        const raw=fs.readFileSync(join(raiz,file),'utf8')
        validar(raw,parser)
        // A auditoria compara o texto inteiro, antes da limpeza para tocar.
        const song={...meta,...imported({...meta,raw}),sections:parser.parse(raw)}
        const {issues,checks,metrics,recommendation}=inspectSong(song,raw)
        record.issues.push(...issues)
        Object.assign(record.checks,checks)
        record.metrics=metrics
        if(variant==='main')main=song
        else if(main)record.issues.push(...compareVersions(main,song))
        else record.issues.push({code:'principal-ausente',severity:'review'})
        if(recommendation && !record.issues.length){
          record.recommendation=recommendation
          recommended[file]=recommendation.capo
        }
      }catch(e){record.issues.push({code:'importacao',detail:e.message,severity:'error'})}
    }
    if(item.sections)records.push({name:item.name,artist:item.artist,slug:item.slug,variant:'guide',
      issues:[{code:'guia-parcial',severity:'warning'}],checks:{vocal:'PENDENTE'}})
  }
  for(const name of fs.readdirSync(join(raiz,'cifras'))){
    if(!name.endsWith('.txt') || names.has(name))continue
    const record={file:name,variant:'orphan',...await conferirOrigem(name)}
    record.issues.push({code:'arquivo-fora-do-catalogo',severity:'error'})
    records.push(record)
  }
  return {records,recommended}
}

function regressions(out){
  const files=fs.readdirSync(join(raiz,'testes')).filter(f=>/\.test\.[cm]js$/.test(f))
  const tests=spawnSync(process.execPath,['--no-warnings','--test',...files],{cwd:join(raiz,'testes'),encoding:'utf8'})
  fs.writeFileSync(join(out,'testes.txt'),tests.stdout+'\n'+tests.stderr)
  return tests.status===0
}

async function audit(){
  const dir=join(homedir(),'Cifras-Note-auditoria')
  fs.mkdirSync(dir,{recursive:true})
  const out=fs.mkdtempSync(join(dir,'execucao-'))
  console.log('Auditoria local em',out)
  const {records,recommended}=await analyze()
  const run=await visual(raiz,out,{recommended})
  const passed=regressions(out)
  for(const r of records){
    const frames=run.results.filter(x=>key(x)===key(r))
    r.pages=frames.reduce((n,x)=>n+x.pages,0)
    const displayed=run.inventory.find(v=>key(v)===key(r))
    if(r.sha256 && displayed?.sha256!==r.sha256)r.issues.push({code:'arquivo-diferente-na-tela',severity:'error'})
    r.corrections=[...new Set(frames.flatMap(f=>f.corrections||[]))]
    const complete=screens.every(([screen])=>frames.some(f=>f.screen===screen && f.pages>0))
    if(!complete)r.issues.push({code:'cobertura-incompleta',severity:'error'})
    if(!passed)r.issues.push({code:'regressao',severity:'error'})
    if(run.errors.length)r.issues.push({code:'console',severity:'error'})
    for(const f of frames)for(const problem of f.issues)
      r.issues.push({...problem,screen:f.screen,severity:problem.code==='sobra'?'warning':'error'})
    for(const [label,names] of Object.entries({
      mobile:['pequeno','iphone','horizontal','celular-grande','maxima'],
      desktop:['tablet','mac','monitor','palco','ampliada'],transformations:['transposta','sem-capo','recomendada']
    })){
      r.checks[label]=names.every(name=>frames.some(f=>f.screen===name && f.pages && !f.issues.length))?'OK':'VERIFICAR'
    }
    r.checks.navigation=complete && !frames.some(f=>f.issues.some(i=>['navegacao','voltar','selecao'].includes(i.code)))?'OK':'VERIFICAR'
    r.status=classify(r)
  }
  const sources=records.filter(r=>r.variant!=='guide')
  const summary={technicallyPassed:sources.filter(r=>!r.issues.some(i=>i.severity==='error')).length,
    unverifiedHistory:sources.filter(r=>r.checks.download!=='OK').length,
    musicReviews:new Set(sources.filter(r=>r.status==='NECESSITA REVISÃO MUSICAL').map(r=>r.slug)).size,
    songs:new Set(sources.map(r=>r.slug).filter(Boolean)).size,sources:sources.length,
    guides:records.length-sources.length,configurations:screens.length,pages:records.reduce((n,x)=>n+x.pages,0),
    status:count(sources.map(r=>r.status)),issues:count(records.flatMap(r=>r.issues.map(i=>i.code))),
    regressions:passed,console:run.errors}
  const report={at:new Date().toISOString(),out,summary,screens,records}
  const file=join(out,'relatorio.json')
  fs.writeFileSync(file,JSON.stringify(report,null,2))
  fs.writeFileSync(join(out,'index.html'),render(report,run.captures))
  const latest=join(dir,'ultima')
  fs.mkdirSync(latest,{recursive:true})
  fs.copyFileSync(file,join(latest,'relatorio.json'))
  console.log(summary,file)
  if(!records.length || records.some(r=>r.issues.some(i=>i.severity==='error')))process.exitCode=1
  else if(records.some(r=>r.issues.some(i=>i.severity==='review')))process.exitCode=2
}
module.exports={analyze,classify}
if(require.main===module)audit().catch(error=>{console.error(error);process.exitCode=1})
