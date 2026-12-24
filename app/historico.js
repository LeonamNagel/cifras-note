import {read,write,songId} from './catalog.js'
import {createCounter,summarize,validPlays} from './tocadas.js'

const $=selector=>document.querySelector(selector)
const describe=s=>({song:songId(s),name:s.name,artist:s.artist || '',tone:s.key || '',version:s.variant || ''})
function duration(seconds){
  const minutes=Math.max(1,Math.round(seconds/60))
  return minutes<60?minutes+' min':Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')
}
const times=n=>n+(n===1?' vez':' vezes')
function node(tag,text='',cls=''){
  const el=document.createElement(tag)
  el.textContent=text
  el.className=cls
  return el
}

// Fica nos ajustes da pessoa. Não guarda áudio nem o texto reconhecido.
export function setupHistory({songs,toast}){
  const dialog=$('#history'),body=$('#historyBody'),keep=$('#historyOn')
  let on=read('historyOn',true)!==false,started=false,warned=false
  const load=()=>{
    const list=read('history',[])
    return validPlays(list)?list:[]
  }
  const counter=createCounter({load,save(list){
    if(on && !write('history',list) && !warned){
      warned=true
      toast('Sem espaço para guardar o histórico.')
    }
  }})
  const active=()=>on && !document.hidden && !$('dialog[open]')
  let ticks=0
  setInterval(()=>{
    counter.tick(Date.now(),active())
    if(++ticks%6===0)counter.flush()
  },5000)
  for(const event of ['pointerdown','keydown'])window.addEventListener(event,()=>counter.touch(Date.now()),{passive:true})
  document.addEventListener('visibilitychange',()=>{
    // Feche a conta do trecho que acabou de ficar visível ou escondido.
    counter.tick(Date.now(),on && document.hidden && !$('dialog[open]'))
    counter.flush()
  })
  window.addEventListener('pagehide',()=>counter.flush())

  function section(title,items,row,hint){
    if(!items.length)return
    body.append(node('h3',title))
    if(hint)body.append(node('p',hint))
    const list=node('ol')
    for(const item of items){
      const [name,small,value]=row(item),li=node('li')
      const label=node('span',name)
      if(small)label.append(node('small',small))
      li.append(label,node('b',value))
      list.append(li)
    }
    body.append(list)
  }
  function render(){
    const data=summarize(load(),songs.map(describe))
    const use=item=>times(item.times)+' · '+duration(item.seconds)
    body.replaceChildren()
    body.append(node('p',data.times?times(data.times)+' tocando · '+duration(data.seconds)+' no total':
      'Nada tocado ainda. Conta quando a música fica pelo menos 1 minuto e meio na tela, com versos acompanhados ou viradas.'))
    section('Músicas mais tocadas',data.songs.slice(0,10),s=>[s.name,s.artist,use(s)])
    section('Artistas mais tocados',data.artists.slice(0,10),a=>[a.name,'',use(a)])
    section('Bons para puxar mais',data.wanted.slice(0,10),a=>[a.name,'',a.available+' no app'],'Vocês tocam bastante e há poucas músicas no app.')
    section('Largadas cedo',data.dropped.slice(0,10),s=>[s.name,s.artist,times(s.times)])
    if(data.times && data.unplayed.length){
      const details=node('details')
      details.append(node('summary','Ainda não tocadas · '+data.unplayed.length))
      const list=node('ul')
      for(const s of data.unplayed)list.append(node('li',[s.name,s.artist].filter(Boolean).join(' · ')))
      details.append(list)
      body.append(details)
    }
    keep.checked=on
    $('#historyClear').disabled=!load().length
  }
  $('#openHistory').onclick=()=>{
    $('#openHistory').closest('dialog')?.close()
    counter.flush()
    render()
    dialog.showModal()
  }
  keep.onchange=()=>{
    if(!keep.checked)counter.flush()
    on=keep.checked
    write('historyOn',on)
    // O que passou com o histórico desligado não entra depois.
    counter.drop(Date.now())
  }
  $('#historyClear').onclick=()=>{
    if(!confirm('Apagar todo o histórico deste navegador? Não dá para desfazer.'))return
    write('history',[])
    counter.drop(Date.now())
    render()
  }
  return {
    open(song){
      counter.tick(Date.now(),active())
      counter.open(describe(song),Date.now(),!started)
      started=true
    },
    view:(page,total)=>counter.view(page,total,Date.now()),
    verse:anchor=>counter.verse(anchor,Date.now())
  }
}
