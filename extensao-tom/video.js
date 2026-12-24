// Roda dentro do player embutido. O Cifras Note manda o tom, e o som do vídeo
// passa pelo Rubber Band antes de sair.
const CASAS=['https://cifrasnote.leonamnagel.com.br','https://cifras-note.leonamnagel.workers.dev']
const nossa=origem=>CASAS.includes(origem)||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem)

let semitons=0,no,contexto,video,ligando,pagina

const avisa=dados=>pagina&&window.parent.postMessage({cifrasNote:'tom',...dados},pagina)

async function liga(){
  video=document.querySelector('video')
  if(!video)return
  const novo=new AudioContext({latencyHint:'playback'})
  try{
    // O Chrome só libera o som depois de um toque. Ligar o vídeo num contexto
    // parado deixaria a música muda.
    novo.resume()
    if(novo.state!=='running')await new Promise((ok,erro)=>{
      novo.onstatechange=()=>novo.state==='running'&&ok()
      setTimeout(()=>erro(new Error('som ainda não liberado')),1500)
    })
    const bytes=await (await fetch(chrome.runtime.getURL('rubberband.wasm'))).arrayBuffer()
    const modulo=await WebAssembly.compile(bytes)
    await novo.audioWorklet.addModule(chrome.runtime.getURL('som.js'))
    const tom=new AudioWorkletNode(novo,'tom',{outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',processorOptions:{modulo}})
    tom.port.onmessage=({data})=>avisa(data)
    novo.createMediaElementSource(video).connect(tom).connect(novo.destination)
    video.addEventListener('seeking',()=>tom.port.postMessage('zera'))
    contexto=novo
    no=tom
  }catch(erro){
    novo.close()
    throw erro
  }
}

async function aplica(){
  if(!no){
    if(!semitons)return avisa({semitons:0})
    try{await (ligando??=liga().finally(()=>ligando=null))}
    catch(erro){return avisa({erro:String(erro.message||erro)})}
    if(!no)return
  }
  if(contexto.state!=='running')contexto.resume()
  no.port.postMessage(semitons)
  avisa({semitons})
}

window.addEventListener('message',({source,origin,data})=>{
  if(source!==window.parent||!nossa(origin)||data?.cifrasNote!=='mudar-tom')return
  if(!Number.isInteger(data.semitons)||Math.abs(data.semitons)>12)return
  pagina=origin
  semitons=data.semitons
  aplica()
})
document.addEventListener('playing',()=>{if(semitons||no)aplica()},true)
