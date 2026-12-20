// Procura a melodia das músicas do catálogo em uma coleção de MIDIs já baixada.
// Feito para o Lakh MIDI Dataset: https://colinraffel.com/projects/lmd/
// Uso: node ferramentas/colecao-midi.mjs pasta [artista/musica ...]
// Na pasta: lmd_full/ e md5_to_paths.json, ou clean_midi/ com uma pasta por
// artista. Qualquer pasta de arquivos "Artista - Música.mid" também serve.
import {readFile,copyFile,mkdir,readdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {choose,versionsOf,save,reindex} from './melodias.mjs'
import {songs} from '../app/songs.js'
import {repertorio} from '../app/repertorio.js'

const originals=join(import.meta.dirname,'..','originais','melodias')
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/([a-z])([A-Z])/g,'$1 $2')
  .toLowerCase().replace(/['’´`.]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const small=new Set('a o e de da do das dos os as the of and to in i an'.split(' '))

export async function indexFolder(folder){
  const list=[]
  const add=(file,path)=>{
    const [dir,name]=path.split('/').slice(-2).length>1?path.split('/').slice(-2):['',path]
    list.push({file,dir:clean(dir),name:clean(name.replace(/(\.\d+)?\.(mid|midi|kar)$/i,''))})
  }
  const table=join(folder,'md5_to_paths.json')
  if(existsSync(table))for(const [hash,paths] of Object.entries(JSON.parse(await readFile(table,'utf8'))))
    for(const path of new Set(paths.map(p=>p.split('/').slice(-2).join('/'))))add(join(folder,'lmd_full',hash[0],hash+'.mid'),path)
  for(const path of await readdir(folder,{recursive:true}))
    if(!path.startsWith('lmd_full') && /\.(mid|midi|kar)$/i.test(path))add(join(folder,path),path)
  return list
}
// Nomes de arquivo trazem letra trocada, acento quebrado e palavra faltando.
function near(a,b){
  if(a===b)return true
  const room=a.length>=9?2:a.length>=5?1:0
  if(!room || Math.abs(a.length-b.length)>room)return false
  let row=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]!==b[j-1]))
    row=next
  }
  return row[b.length]<=room
}
export function alike(title,text){
  const words=title.split(' ').filter(w=>!small.has(w) && w.length>2),have=text.split(' ')
  if(!words.length)return false
  const hits=words.filter(w=>have.some(h=>near(w,h)))
  const size=hits.join('').length/words.join('').length
  return hits.length>=Math.min(2,words.length) && hits.join('').length>=5 && size>=(words.length>3?.6:.75)
}
// Com o artista no nome é quase certo. Sem ele, só título longo ou sem sobras.
export function candidates(index,song,limit=25){
  const name=clean(song.name.replace(/\(.*?\)/g,'')),tight=name.replaceAll(' ','')
  const artist=clean(song.artist).split(' ').filter(w=>!small.has(w) && w.length>2)
  const found=new Map()
  for(const item of index){
    const own=item.name.replaceAll(' ','')
    const known=artist.some(w=>(item.dir+' '+item.name).includes(w)),rest=own.length-tight.length
    if(!(tight.length>=5?own.includes(tight):(' '+item.name+' ').includes(' '+name+' '))){
      // O nome parecido vale menos: entra por último e passa pela prova dura.
      if(known && alike(name,item.name) && !found.has(item.file))found.set(item.file,{file:item.file,rank:2.5})
      continue
    }
    const rank=known?3:rest<=3 && tight.length>=8?2:tight.length>=12?1:0
    if(rank>(found.get(item.file)?.rank || 0))found.set(item.file,{file:item.file,rank})
  }
  return [...found.values()].sort((a,b)=>b.rank-a.rank).slice(0,limit)
}

async function main([folder,...slugs]){
  if(!folder || !existsSync(folder))throw Error('Indique a pasta da coleção')
  const index=await indexFolder(folder)
  let ready=0
  for(const song of [...songs,...repertorio]){
    if(slugs.length && !slugs.includes(song.slug))continue
    try{
      const {list}=await versionsOf(song.slug),files=[]
      for(const {file,rank} of candidates(index,song))
        if(existsSync(file))files.push({name:file,data:await readFile(file),alheio:rank<3})
      const base=song.slug.replaceAll('/','--')+'@'
      // Os arquivos já baixados do site entram na mesma escolha. O x- marca
      // os que não trazem o artista no nome.
      if(existsSync(originals))for(const name of await readdir(originals))
        if(name.startsWith(base))files.push({name:join(originals,name),data:await readFile(join(originals,name)),alheio:name.includes('@x-')})
      if(!files.length || !list.length)continue
      const {best,reasons}=choose(files,list)
      if(!best){console.log('—',song.slug,files.length+' arquivos',reasons.slice(0,2).join(' | '));continue}
      await save(song.slug,best.melody)
      if(!best.file.name.startsWith(originals)){
        await mkdir(originals,{recursive:true})
        await copyFile(best.file.name,join(originals,base+'colecao-'+basename(best.file.name).replace(/[^\w.-]/g,'').slice(0,50)))
      }
      ready++
      console.log('OK',song.slug,best.melody.approx?'sem letra':'com letra',JSON.stringify(best.report.main || Object.values(best.report)[0]))
    }catch(e){console.log('ERRO',song.slug,e.message)}
  }
  console.log(ready,'melodias nesta busca,',await reindex(),'no total')
}
if(process.argv[1]===import.meta.filename)await main(process.argv.slice(2))
