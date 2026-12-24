import {readPage,detectLanguage} from './leitura.js'
import {createTracker} from './seguir.js'
import {createEar,packageState,install,supported} from './voz.js'
import {createPanel,names} from './painel.js'

let pre=null,source='',rows=[],tracker=null,lang='pt-BR',held=false,lock=null,song='',attempt=0
const verse=new Highlight(),ahead=new Highlight()
ahead.priority=-1
CSS.highlights.set('cifras-verso',verse)
CSS.highlights.set('cifras-palpite',ahead)
const saved=await chrome.storage.local.get({idiomas:{},online:{}})
const save=()=>chrome.storage.local.set(saved)

const box=row=>row.range.getBoundingClientRect()
// O site prende os diagramas no topo. Deixe abaixo deles o verso
// anterior com seu acorde, que ainda pode estar sendo cantado.
function covered(x){
  for(let el=document.elementFromPoint(x,4);el;el=el.parentElement)
    if(/fixed|sticky/.test(getComputedStyle(el).position))return el.getBoundingClientRect().bottom
  return 0
}
function scroll(index){
  const rect=box(rows[index])
  if(!rect.height)return
  const distance=rect.top-Math.max(innerHeight/4,covered(rect.left+4)+rect.height*4)
  if(Math.abs(distance)<8)return
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
  scrollBy({top:distance,behavior:calm?'auto':'smooth'})
}
function mark(highlight,index){
  highlight.clear()
  if(index>=0)highlight.add(rows[index].range)
}

function follow(position=-1){
  tracker?.reset()
  mark(verse,-1)
  mark(ahead,-1)
  tracker=createTracker(rows.map(row=>row.text),{lang,kinds:rows.map(row=>row.kind),
    view:()=>Math.max(0,rows.findIndex(row=>box(row).top>0)),
    move(index){
      // A rolagem manual vale até a voz reconhecer o próximo verso.
      held=false
      mark(verse,index)
      scroll(index)
    },
    showGuess(index){
      mark(ahead,index)
      if(!held)scroll(index)
    },
    hideGuess(index,result){
      mark(ahead,-1)
      if(result==='repetiu' && !held)scroll(tracker.position())
    }
  })
  if(position>=0)tracker.seek(position)
}

const ear=createEar({
  begin:()=>tracker.begin(),
  hear:list=>tracker.hear(list),
  quiet:()=>tracker.pause(),
  state:text=>panel.state(text,true),
  fail(text){
    stop()
    panel.message(text,[['Tentar de novo',start]])
    panel.open()
  }
})
function stop(){
  attempt++
  ear.stop()
  tracker?.reset()
  mark(verse,-1)
  mark(ahead,-1)
  lock?.release().catch(()=>{})
  lock=null
  panel.state('Voz',false)
}
async function listen(local){
  panel.open(false)
  held=false
  ear.start(lang,local)
  // Quem toca não mexe no computador, e a tela apagaria no meio da música.
  try{
    const acquired=await navigator.wakeLock.request('screen')
    if(ear.active() && !lock)lock=acquired
    else acquired.release()
  }catch{}
}
function online(){
  saved.online[lang]=true
  save()
  listen(false)
}
async function download(){
  const wanted=lang
  panel.message('Baixando o pacote de '+names[wanted]+'. Pode levar alguns minutos.',[['Usar online enquanto isso',online]])
  const done=await install(wanted)
  if(done){
    delete saved.online[wanted]
    save()
  }
  if(lang!==wanted)return
  if(done && ear.active())return panel.message('Pacote de '+names[wanted]+' pronto. Ele vale a partir da próxima vez que ligar a voz.')
  if(done)panel.message('Pacote de '+names[wanted]+' pronto.',[['Começar',start]])
  else panel.message('O pacote de '+names[wanted]+' não foi instalado.',[['Tentar de novo',download],['Usar online',online]])
  panel.open()
}
// Explica o que falta para ouvir este idioma. Nada baixa sem um clique.
function explain(state){
  const name=names[lang]
  if(state==='available')panel.message('Pacote de '+name+' instalado. A voz é processada neste computador.')
  else if(state==='downloadable')panel.message(
    (saved.online[lang]?'Usando o serviço de voz online. ':'')+'Para ouvir '+name+' neste computador, falta baixar o pacote de voz. Online, o áudio vai para o serviço de voz do navegador.',
    [['Baixar',download],['Usar online',online]])
  else if(state==='downloading')panel.message('O pacote de '+name+' está sendo baixado.',[['Conferir',start],['Usar online enquanto isso',online]])
  else panel.message('O Chrome não oferece o pacote de '+name+' neste computador. Online, o áudio vai para o serviço de voz do navegador.',[['Usar online',online]])
}
async function start(){
  if(!supported){
    panel.message('Este navegador não oferece reconhecimento de fala. Use o Google Chrome.')
    return panel.open()
  }
  const turn=++attempt
  const state=await packageState(lang)
  if(turn!==attempt)return
  if(state==='available')return listen(true)
  if(saved.online[lang])return listen(false)
  explain(state)
  panel.open()
}

const panel=createPanel({
  toggle:()=>ear.active()?stop():start(),
  async opened(){
    const asked=lang,state=await packageState(asked)
    if(asked===lang)explain(state)
  },
  async language(value){
    const again=ear.active()
    stop()
    lang=value
    saved.idiomas[song]=value
    save()
    follow()
    if(again)return start()
    explain(await packageState(lang))
  }
})

// O site troca os elementos ao mudar tom, versão ou música, sem recarregar.
function refresh(){
  const current=document.querySelector('main pre') || document.querySelector('pre')
  const text=current?.textContent || ''
  if(current===pre && text===source && rows.every(({range})=>range.startContainer.isConnected && !range.collapsed))return
  const before=rows.map(row=>row.text).join('\n'),position=tracker?.position() ?? -1
  pre=current
  source=text
  rows=pre?readPage(pre):[]
  const same=rows.length && rows.map(row=>row.text).join('\n')===before
  if(!same){
    if(ear.active())stop()
    song=location.pathname.split('/').slice(1,3).join('/')
    lang=saved.idiomas[song] || detectLanguage(rows.map(row=>row.text))
    panel.language(lang)
    panel.open(false)
  }
  panel.show(rows.length>0)
  if(rows.length)follow(same && ear.active()?position:-1)
}
refresh()
setInterval(()=>{if(!document.hidden)refresh()},500)

for(const type of ['wheel','touchmove'])addEventListener(type,()=>{held=true},{passive:true})
addEventListener('keydown',event=>{
  if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))held=true
})
// Com a voz ligada, um clique no verso leva a posição até ele.
addEventListener('click',event=>{
  if(!ear.active() || !pre?.contains(event.target) || event.target.closest('b,a,button'))return
  const index=rows.findIndex(row=>[...row.range.getClientRects()].some(r=>
    event.clientY>=r.top && event.clientY<=r.bottom && event.clientX>=r.left-40 && event.clientX<=r.right+40))
  if(index>=0)tracker.seek(index)
})
document.addEventListener('visibilitychange',()=>{if(document.hidden && ear.active())stop()})
addEventListener('pagehide',()=>{if(ear.active())stop()})
