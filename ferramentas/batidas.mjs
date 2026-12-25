// Junta o que baixar-batidas.cjs trouxe num arquivo só, batidas/indice.json.
//   node ferramentas/batidas.mjs            monta com os vídeos já conferidos
//   node ferramentas/batidas.mjs --videos   confere antes os vídeos novos no YouTube
import {readFile,readdir,rename,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'

const folder=fileURLToPath(new URL('../batidas/',import.meta.url))
const letters={'':'.',
  'Batida normal para baixo':'d','Batida normal para cima':'u',
  'Batida acentuada para baixo':'D','Batida acentuada para cima':'U',
  'Batida nos bordões para baixo':'b','Batida nos bordões para cima':'B',
  'Batida nas cordas agudas para baixo':'a','Batida nas cordas agudas para cima':'A',
  'Batida acentuada nas cordas agudas para baixo':'H',
  'Palm mutting para baixo':'p','Palm mutting acentuado para baixo':'P',
  'Batida meio abafada para baixo':'m','Batida meio abafada para cima':'M',
  'Abafada completa':'x'}

// Um gesto que não conhecemos, ou tempos fora do lugar, param a montagem:
// tocar errado seria pior do que não tocar.
export function compact({nome,bpm,passos}){
  const line=passos.map(p=>letters[p.texto])
  const strange=passos.find((_,i)=>line[i]===undefined)
  if(strange)throw Error('Gesto desconhecido: '+strange.texto+' (tipo '+strange.tipo+')')
  const beats=passos.flatMap((p,i)=>/^\d+$/.test(p.tempo)?[i]:[])
  // Às vezes o site omite a pausa do fim. Só completa quando falta um passo ou
  // quando o último tempo tem só ele: nos outros casos, seria adivinhar.
  if(beats.length>1){
    const size=beats[1]-beats[0],last=passos.length-beats.at(-1)
    if(last<size && (last===1 || last===size-1))line.push(...'.'.repeat(size-last))
  }
  const per=line.length/beats.length
  if(!beats.length || !Number.isInteger(per) || beats.some((at,i)=>at!==i*per || Number(passos[at].tempo)!==i+1))
    throw Error('Tempos fora do lugar: '+passos.map(p=>p.tempo).join(' '))
  if(!line.some(c=>c!=='.'))throw Error('Batida vazia')
  if(!(bpm>=20 && bpm<=300))throw Error('Andamento estranho: '+bpm)
  return {nome:nome || 'Batida',bpm,tempos:beats.length,passos:line.join('')}
}
const readJson=(file,fallback)=>readFile(path.join(folder,file),'utf8').then(JSON.parse,e=>{if(e.code==='ENOENT')return fallback;throw e})

// O YouTube diz, sem chave, se o vídeo existe e se toca fora do site dele.
async function check(ids,known){
  const fresh=ids.filter(id=>known[id]===undefined)
  console.log(fresh.length+' vídeos para conferir')
  for(const [i,id] of fresh.entries()){
    const response=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+id))
    if(response.ok){
      const {title,author_name}=await response.json()
      known[id]={titulo:title,canal:author_name}
    }else if([400,401,403,404].includes(response.status))known[id]={erro:response.status}
    else throw Error('O YouTube respondeu '+response.status+'. Rode de novo mais tarde.')
    if(i%50===49 || i===fresh.length-1)await writeFile(path.join(folder,'videos.json'),JSON.stringify(known,null,1)+'\n')
    await new Promise(r=>setTimeout(r,150))
  }
}

async function main(){
  const files=(await readdir(folder)).filter(f=>f.includes('--') && f.endsWith('.json')).sort()
  const pages=await Promise.all(files.map(async f=>[f.slice(0,-5),await readJson(f)]))
  const known=await readJson('videos.json',{})
  if(process.argv.includes('--videos'))await check([...new Set(pages.map(([,p])=>p.video).filter(Boolean))],known)
  const index={},problems=[]
  let rhythms=0,videos=0
  for(const [name,page] of pages){
    const list=page.batidas.flatMap(b=>{
      try{return [compact(b)]}catch(error){problems.push(name+' · '+b.nome+': '+error.message);return []}
    })
    const works=page.video && known[page.video]?.titulo
    if(!list.length && !works)continue
    index[name]={...(works?{v:page.video}:{}),...(list.length?{b:list}:{})}
    rhythms+=!!list.length
    videos+=!!works
  }
  const target=path.join(folder,'indice.json')
  await writeFile(target+'.parte',JSON.stringify(index))
  await rename(target+'.parte',target)
  console.log(pages.length+' páginas: '+rhythms+' com batida, '+videos+' com vídeo que toca aqui.')
  if(problems.length)console.log(problems.length+' batidas de fora:\n  '+problems.join('\n  '))
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1})
