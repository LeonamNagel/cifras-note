// Ajustes na nuvem. O navegador guarda a lista do que mudou e ainda não
// chegou lá. Sem rede ou sem login, ela espera a próxima vez.
const waiting='nuvem:pendente', owner='nuvem:quem', address='/dados/ajustes.json', format='cifras-note-nuvem-1'
const SLICE=500000
export const local=host=>['127.0.0.1','localhost'].includes(host)

// Quem já sincronizou aqui não fica esperando uma rede lenta para abrir o app.
const HURRY=700
export function createSync({storage,ask,login=()=>{},restart=()=>{},arrived=()=>{},hurry=HURRY}){
  const dirty=()=>{
    try{return new Set(JSON.parse(storage.getItem(waiting)) || [])}catch{return new Set()}
  }
  const keep=set=>set.size?storage.setItem(waiting,JSON.stringify([...set])):storage.removeItem(waiting)
  const own=()=>Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k.startsWith('cifras:'))
  let busy=null
  function mark(key){keep(dirty().add(key))}
  async function bring(){
    if(!storage.getItem(owner))return fetchAll(()=>true)
    let onTime=true
    const late=new Promise(resolve=>setTimeout(()=>{onTime=false;resolve(false)},hurry))
    return Promise.race([fetchAll(()=>onTime),late])
  }
  async function fetchAll(useful){
    try{
      const response=await ask(address,{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout?.(4000)})
      if(response.type==='opaqueredirect'){login();return false}
      if(!response.ok)return false
      const {format:kind,entries,quem}=await response.json()
      if(kind!==format || !entries || typeof entries!=='object')return false
      // Outra pessoa entrou neste aparelho: os ajustes da anterior não são dela.
      const before=storage.getItem(owner)
      if(before && before!==quem){
        own().forEach(k=>storage.removeItem(k))
        storage.removeItem(waiting)
        // O app já está na tela com os dados da anterior: comece de novo.
        if(!useful()){storage.removeItem(owner);restart();return false}
      }
      storage.setItem(owner,quem)
      const mine=dirty()
      for(const [k,v] of Object.entries(entries)){
        if(!k.startsWith('cifras:') || mine.has(k))continue
        if(v===null)storage.removeItem(k)
        else storage.setItem(k,v)
      }
      for(const k of own())if(!(k in entries))mine.add(k)
      keep(mine)
      // O app já abriu e leu os ajustes antigos: avise para ele ler de novo.
      if(!useful()){arrived();return false}
      return true
    }catch{return false}
  }
  async function post(changes,keepalive){
    // Sem saber de quem são os ajustes, nada sai daqui.
    const quem=storage.getItem(owner)
    if(!quem)return
    const body=JSON.stringify({format,quem,changes})
    try{
      const response=await ask(address,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:keepalive && body.length<20000})
      if(response.status===409)return restart()
      if(response.status!==204)return
      // O que mudou de novo durante o envio continua na lista.
      const left=dirty()
      for(const [k,v] of Object.entries(changes))if(storage.getItem(k)===v)left.delete(k)
      keep(left)
    }catch{}
  }
  async function push(leaving){
    let changes={},size=0
    const slices=[]
    for(const k of dirty()){
      const v=storage.getItem(k),weight=k.length+(v?.length || 0)
      if(size && size+weight>SLICE){slices.push(changes);changes={};size=0}
      changes[k]=v
      size+=weight
    }
    if(size)slices.push(changes)
    for(const slice of slices)await post(slice,leaving)
  }
  // Um envio por vez, para um antigo não chegar depois de um novo.
  function send(leaving=false){
    if(leaving)return push(true)
    return busy=(busy || Promise.resolve()).then(()=>push(false))
  }
  return {mark,bring,send,pending:()=>dirty().size>0}
}
