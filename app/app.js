import './versao.js'
import {detectLanguage} from './idioma.js'
import {createLibrary} from './library.js'
import {setupHome,landing} from './inicio.js'
import {styles,moods} from './estilos.js'
import {catalog,songId,write,asked,startCatalog,loadExtras,fillCatalog} from './catalog.js'
import {arrange,chordList,easyCapo} from './harmony.js'
import {setupGuitar} from './guitar.js'
import {setupTuner} from './afinador.js'
import {setupWarmup} from './aquecimento.js'
import {setupPiano} from './piano.js'
import {setupListen} from './ouvir.js'
import {setupStrum,loadIndex,videoOf} from './batidas.js'
import {setupHistory} from './historico.js'
import {rehearsal} from './rehearsal.js'
import {setupStorage} from './storage.js'
import {playable,withoutTabs} from './parser.js'
import {inspectSong,compareVersions} from './quality.js'
import {createVoice} from './voice.js'
import {createRecorder} from './gravador.js'
import {setupPhone,isPhone} from './celular.js'
import {paginate,scroll,progression} from './layout.js'

const $ = selector => document.querySelector(selector)
const icons = {
  mic:'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v3m-3 0h6',
  search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',left:'M20 12H4m7-7-7 7 7 7',right:'M4 12h16m-7-7 7 7-7 7',
  down:'M6 9l6 6 6-6',moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14ZM17 3v5m-2.5-2.5h5',
  more:'M5 12h.4m6.4 0h.4m6.4 0h.4',map:'M4 5h2v2H4zM4 11h2v2H4zM4 17h2v2H4zM10 6h10m-10 6h10m-10 6h10',
  repeat:'M17 3l3 3-3 3M4 12v-2a4 4 0 0 1 4-4h12M7 21l-3-3 3-3m13-3v2a4 4 0 0 1-4 4H4',
  save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',open:'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
  sound:'M4 9v6m4-10v14m4-16v18m4-14v10m4-8v6',
  full:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  exit:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  star:'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9-4.3-4.1 5.9-.8z',
  plus:'M4 12h16M12 4v16',
  history:'M4 20h16M7 16v-5m5 5V5m5 11V9',
  far:'M3 19 9 5m12 14L15 5M12 5v2m0 4v2m0 4v2',
  keys:'M4 5h16v14H4zM9.3 5v8m5.4-8v8M9.3 13v6m5.4-6v6',
  tune:'M4 7h9m5 0h2M4 17h2m5 0h9M18 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  undo:'M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 0 10',rec:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  play:'M7 4.5v15l12-7.5z',home:'M4 11l8-7 8 7M6 9.5V20h12V9.5',
  strum:'M7 4v15m-3-3l3 3 3-3M17 20V5m-3 3l3-3 3 3',
  warm:'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M6 11a6 6 0 0 0 12 0M12 17v4M2 9v4M22 9v4',
  tuner:'M4 18a8 8 0 0 1 16 0M12 18l4-8M12 5v2',
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
function read(key, fallback){
  try {return JSON.parse(localStorage.getItem(key)) ?? fallback}
  catch {return fallback}
}
const library='cifras:library'
let timer
// Dois avisos no mesmo instante aparecem juntos, e nenhum some antes de ser lido.
let toastAt=-Infinity
function toast(message){
  clearTimeout(timer)
  const el=$('#toast')
  const along=!el.hidden && performance.now()-toastAt<600 && !el.textContent.includes(message)
  if(along)message=el.textContent+' '+message
  toastAt=performance.now()
  el.textContent=message
  el.hidden=false
  // Por cima da Biblioteca e das outras janelas abertas.
  if(el.showPopover){
    el.popover='manual'
    if(el.matches(':popover-open'))el.hidePopover()
    el.showPopover()
  }
  timer=setTimeout(()=>{
    el.hidden=true
    if(el.matches?.(':popover-open'))el.hidePopover()
  },along?5200:3200)
}
for(const dialog of document.querySelectorAll('dialog.sheet')){
  const close=document.createElement('button')
  close.className='close'
  close.ariaLabel='Fechar'
  close.textContent='×'
  close.onclick=()=>dialog.close()
  dialog.prepend(close)
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)dialog.close()
  })
}
// Recarregar preserva esta aba. Uma aba nova retoma a última sessão do aparelho.
function currentSession(){
  try{
    const tab=JSON.parse(sessionStorage.getItem('cifras:session'))
    if(typeof tab?.id==='string')return tab
  }catch{}
  return read('cifras:session',{})
}
// O link de uma música vale uma vez. Sem ele no endereço, recarregar a página
// volta ao verso em que a pessoa está.
const link=asked(location.search)
const session=link?{id:link}:currentSession()
const wanted=new URLSearchParams(location.search).get('musica')
if(wanted!==null){
  history.replaceState(null,'',location.pathname+location.hash)
  // Link vazio não pede música nenhuma. Na primeira visita, não há onde voltar.
  if(!link && wanted.trim())toast('Não achei essa música.'+(session.id?' O app abriu onde você estava.':''))
}
const {saved,first,initial,loaded}=await startCatalog(session)
const songs=[loaded,...saved]
let base=initial || loaded
const source=item=>item.variants?.find(v=>v.variant===read('cifras:version:'+songId(item))) || item.variants?.[0] || item
const toneKey=v=>'tone:'+songId(v)+':'+v.variant
const easyOn=()=>read('cifras:easyCapo',false)===true
function prepared(item){
  const version=source(item)
  const saved=read('cifras:'+toneKey(version),{}) || {}
  // Com o Capo fácil, a escolha guardada antes fica intacta para quando ele for desligado.
  // Só um capo escolhido à mão com ele ligado tem preferência.
  if(!easyOn() || saved.manual)return arrange(version,saved)
  const shift=saved.shift
  return arrange(version,{shift,capo:easyCapo(arrange(version,{shift}))})
}
const picker=$('#songs')
let song=prepared(base),pages=[],page=0,position,zoom,isolated=null
const browse=createLibrary(songs,read,item=>{
  base=item
  start.close()
  select()
},{current:()=>song,toast,refresh(){upcoming();shine()},prepared})
picker.onclick=browse.open
const start=setupHome({songs,catalog,library:browse,current:()=>song,toast,icon,styles,moods})
const plays=setupHistory({songs,toast})
const practice=rehearsal({getSong:()=>song,navigate,toast,repeat:i=>{isolated=i;layout()}})
function shine(){
  const on=browse.favorite(song),button=$('#favorite')
  button.ariaPressed=String(on)
  button.ariaLabel=button.title=(on?'Tirar das favoritas':'Favoritar')+' (V)'
}
// Depois do clique, o foco sai do botão para o Espaço voltar a passar a cifra.
// Quem chegou pelo teclado continua nele: o Enter seguinte tem de funcionar.
function letGo(el){if(el && !el.matches(':focus-visible'))el.blur()}
$('#favorite').onclick=()=>{
  letGo($('#favorite'))
  toast(song.name+(browse.favor(song)?' entrou nas favoritas.':' saiu das favoritas.'))
}
function upcoming(){
  const next=browse.peek()
  handheld.next(next)
  const btn=$('#upcoming')
  const last=pages.length && page===pages.length-1 && isolated===null
  const inFooter=last && !footer.hidden && !footer.classList.contains('carry')
  btn.hidden=!next || inFooter
  const chords=next?chordList(prepared(next)).slice(0,4):[]
  const title=next?'A seguir · '+next.name:''
  btn.textContent=btn.title=[title,...chords].join('  ')
  if(last)$('#next').disabled=!next
  if(!inFooter)return
  const preview=$('#preview')
  preview.style.fontSize=''
  if(!next){preview.textContent='Fim da cifra';return}
  const heading=document.createElement('b')
  heading.textContent=title
  preview.replaceChildren(heading)
  preview.insertAdjacentHTML('beforeend',progression(chords.join(' ')))
}
$('#upcoming').onclick=()=>browse.next()
// Apague o que já foi cantado. A fronteira entre claro e apagado mostra
// onde a roda está, mesmo para quem tirou os olhos da tela.
let trail=[]
function mark(el){
  let past=!!el
  for(const row of trail){
    if(row===el)past=false
    row.classList.toggle('sung',past)
  }
}
// Na virada, pisque o ponto de entrada da página nova.
function arrive(el){
  if(!el)return
  el.classList.remove('arrive')
  void el.offsetWidth
  el.classList.add('arrive')
  el.onanimationend=()=>el.classList.remove('arrive')
}
// De longe, a tela sobe até o verso ficar a um quarto do topo. Assim o olho
// procura sempre na mesma altura. No começo e no fim, a música não sobra.
let distance=false,top=0
const room=()=>Math.max(0,main.firstChild.offsetHeight-main.clientHeight)
function glide(el,smooth){
  if(!distance || !el)return
  // No celular, quem arrastou para ler adiante não é puxado de volta a cada verso.
  if(!smooth || !handheld.reading()){
    top=Math.max(0,Math.min(room(),el.offsetTop-main.clientHeight/4))
    const col=main.firstChild
    col.classList.toggle('gliding',smooth && !calm())
    col.style.transform='translateY('+-top+'px)'
  }
  if(isolated===null)plays.view(trail.indexOf(el),trail.length)
}
// Sem voz, o toque no verso põe o marcador nele. Outro toque no mesmo verso
// tira o marcador. A voz começa dali e assume o destaque no primeiro verso.
let marker=null
function point(el){
  marker=el?.dataset.anchor || null
  for(const row of trail)row.classList.toggle('marked',row===el)
  mark(el)
}
// Com voz ou marcador, as setas andam um verso. Sem eles, quase uma tela.
function stride(by){
  const end=()=>{
    if(by>0 && isolated!==null)navigate(isolated)
    else if(by>0 && browse.peek())browse.next()
  }
  if(listening || marker){
    const lines=trail.filter(el=>el.matches('.line'))
    const now=main.querySelector('[data-anchor="'+position+'"]')
    const at=lines.indexOf(now)
    const target=at>=0?lines[at+by]:by>0?lines.find(el=>el.offsetTop>now?.offsetTop):lines.findLast(el=>el.offsetTop<now?.offsetTop)
    if(!target)return end()
    if(!voice.seek(target)){point(target);track(target);glide(target,true)}
    return
  }
  if(by>0 && top>=room()-1)return end()
  const height=main.clientHeight
  const target=by>0?trail.findLast(el=>el.offsetTop+el.offsetHeight<=top+height && el.offsetTop>top+height/4+1) ||
      trail.find(el=>el.offsetTop>top+height/4+1):
    trail.findLast(el=>el.offsetTop<=top-height*.35) || trail[0]
  track(target)
  glide(target,true)
}
// De longe, seta para cima e para baixo pulam um bloco inteiro: estrofe,
// refrão ou ponte. Subindo várias vezes, chega ao começo da música.
function leap(by){
  const blocks=[]
  for(const el of trail){
    if(blocks.at(-1)?.[0].dataset.section===el.dataset.section)blocks.at(-1).push(el)
    else blocks.push([el])
  }
  const now=main.querySelector('[data-anchor="'+position+'"]') ||
    trail.find(el=>el.offsetTop>=top+main.clientHeight/4-1) || trail[0]
  const at=blocks.findIndex(block=>block.includes(now))
  const target=blocks[Math.max(0,at+by)]
  if(!target)return by>0 && stride(1)
  const line=target.find(el=>el.matches('.line')) || target[0]
  recorder.log('bloco',{sentido:by,secao:Number(line.dataset.section)})
  if(listening && voice.seek(line))return
  if(marker)point(line)
  track(line)
  glide(target[0],true)
}
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
function refollow(){
  mark()
  voice.follow(pages,page)
}
function track(el){
  if(!el?.dataset.anchor)return
  position=el.dataset.anchor
  practice.update(Number(el.dataset.section))
  if(el.classList.contains('singing'))plays.verse(position)
  if(isolated===null){
    const cursor={id:songId(base),position}
    try{sessionStorage.setItem('cifras:session',JSON.stringify(cursor))}catch{}
    write('session',cursor)
  }
}
const main=$('main'), footer=$('footer')
// De longe, o trackpad e a roda do mouse também rolam a letra, para conferir
// algo ou puxar um pouco. O próximo verso cantado traz a tela de volta.
main.addEventListener('wheel',e=>{
  if(!distance || e.ctrlKey)return
  e.preventDefault()
  roll(e.deltaMode===1?e.deltaY*32:e.deltaMode===2?e.deltaY*main.clientHeight:e.deltaY)
},{passive:false})
// Devolve se a letra andou, para o embalo do dedo parar nas pontas.
function roll(step){
  const col=main.firstChild,before=top
  // Um toque no meio da subida segura a letra onde ela está.
  if(col.classList.contains('gliding'))top=-new DOMMatrix(getComputedStyle(col).transform).m42
  top=Math.max(0,Math.min(room(),top+step))
  col.classList.remove('gliding')
  col.style.transform='translateY('+-top+'px)'
  return top!==before
}
const fontKey=()=> 'cifras:font:'+(song.id || song.slug)
let motions=[]
let sliding=false, listening=false, lastBack=-Infinity
// O que a gravação ligou sozinha, ela desliga ao parar. Na Distância, a escuta fica.
let recVoice=false
const recorder=createRecorder({rail:$('#rail'),toast,quiet:isPhone,
  begin(){recVoice=!listening;voice.begin()},
  end(){if(recVoice && listening && !distance)voice.stop();recVoice=false},
  about:()=>({artista:song.artist || '',musica:song.name,versao:song.variant,tom:song.key || '',forma:song.shape || '',capo:song.capo || 0,
    slug:song.slug || '',modo:isPhone()?'celular':distance?'distância':'colunas'})})
// O que a pessoa escolheu para esta música vale mais que a dedução pela letra.
const listenIn=()=>read('cifras:listen:'+songId(base),null) ||
  detectLanguage(song.sections.flatMap(s=>s.lines).map(line=>line.replace(/\[[^\]]*\]/g,'')))
const voice=createVoice({
  toast,log:recorder.log,recording:recorder.active,jump(i){
    const back=i<page
    page=i
    show()
    slide(back?-1:1)
    requestAnimationFrame(()=>arrive(main.querySelector('.singing')))
  },
  onLine(el,manual){if(marker)point();handheld.line(el,manual,trail);track(el);mark(el);glide(el,true)},
  language:listenIn,setLanguage:value=>write('listen:'+songId(base),value),
  onActive(active){
    listening=active
    handheld.listening(active)
    if(!active && !marker)mark()
    const mic=$('#stageVoice')
    mic.ariaPressed=String(active)
    mic.ariaLabel=mic.title=active?'Desligar microfone (Shift)':'Ligar microfone (Shift)'
    lastBack=-Infinity
    main.classList.toggle('listening',active)
    const back=$('#back')
    back.disabled=!active && page===0
    back.title=back.ariaLabel=active?'Reiniciar página · duas vezes para voltar':'Voltar'
  },
  setMode(active){
    voiceSliding=active
    slideMode()
  },
  advance(line){
    turnAhead(line)
  },
  clearCarry(){
    if(footer.classList.contains('carry'))show()
  }
})
// No celular, o modo Distância é a tela inteira do app, com controles próprios.
const handheld=setupPhone({main,icon,toast,roll,wake,
  playing:()=>listening,
  now:()=>trail.find(el=>el.dataset.anchor===position),
  home:()=>glide(trail.find(el=>el.dataset.anchor===position),true),
  go(el){
    if(voice.seek(el))return
    point(el);track(el);glide(el,true)
  },
  next:()=>browse.next(),
  info:()=>({name:song.name,artist:song.artist || '',key:song.key || '—',
    capo:song.capo?'Capo na '+song.capo+'ª casa · forma '+song.shape:song.tuningOffset?'Forma '+song.shape:''}),
  tune:by=>guitar.move(by),
  size:by=>by?resizeFont(by):read('cifras:phoneZoom',1),
  language(value){
    const key='listen:'+songId(base)
    if(!value)return listenIn()
    write(key,value)
    if(listening){voice.stop();$('#voice').click()}
  },
  change(){
    far(isPhone())
    if(!isPhone() && document.body.classList.contains('stage'))stage(false)
    else layout()
  }
})
// Mostra o trecho seguinte com o verso atual ainda na tela. Com janelas
// vizinhas, as colunas andam uma para o lado. Com uma coluna, o verso vai
// para o rodapé.
function turnAhead(line){
  lastBack=-Infinity
  const current=pages[page]
  if(!pages[page+1])return
  const outgoing=current.columns[0]
  const single=current.columns.length===1
  page++
  position=single?pages[page].start:line.dataset.anchor
  show(single?line:null)
  if(single)return
  slide(1,outgoing)
  arrive(line)
}
// As janelas vizinhas valem com a voz acompanhando ou com o piano aberto:
// nos dois, a tela anda sozinha e o próximo trecho precisa aparecer antes.
let voiceSliding=false,pianoShown=false
function slideMode(){
  const active=voiceSliding || pianoShown
  if(sliding===active)return
  sliding=active
  if(!distance)layout()
}
// O movimento mostra para que lado a música andou. Com janelas vizinhas, a
// coluna que sai é conservada apenas durante a animação.
function slide(direction,outgoing){
  if(calm())return
  const columns=[...main.children]
  const step=sliding && columns[1]?columns[1].offsetLeft-columns[0].offsetLeft:main.clientWidth*.12
  if(outgoing){
    const ghost=outgoing.cloneNode(true)
    ghost.classList.add('outgoing')
    ghost.setAttribute('aria-hidden','true')
    ghost.style.width=columns[0].offsetWidth+'px'
    ghost.style.left=direction>0?-step+'px':columns.length*step+'px'
    main.append(ghost)
  }
  for(const col of main.children){
    const motion=col.animate([{transform:'translateX('+direction*step+'px)'},{transform:'translateX(0)'}],
      {duration:280,easing:'ease-out'})
    motions.push(motion)
    if(col.matches('.outgoing'))motion.onfinish=()=>col.remove()
  }
}
let shownId
// No celular, a música abre já ouvindo: as mãos estão no violão.
function phoneListen(){
  if(!isPhone() || listening || !handheld.wanted() || document.querySelector('dialog[open]') || piano.opened() || strum.opened())return
  if(!(window.SpeechRecognition || window.webkitSpeechRecognition) || !song.sections.some(s=>s.lines.length))return
  $('#voice').click()
}
function select(anchor,keep=false){
  lastBack=-Infinity
  marker=null
  if(!keep)isolated=null
  const before=song.capo
  song=prepared(base)
  if(!keep && easyOn() && (song.capo || before))toast(song.capo?'Capo na '+song.capo+'ª casa':'Sem capo')
  letGo(picker)
  letGo(document.activeElement)
  $('#title').textContent=song.name
  $('#songHeading').textContent=song.name+' · '+(song.artist || 'Minha cifra')
  const artist=document.createElement('small')
  artist.textContent=song.artist || 'Minha cifra'
  $('#title').append(artist)
  const shape=song.capo?' · '+song.shape+' / '+song.capo+'ª':song.tuningOffset?' · '+song.shape:''
  const tone='Tom '+(song.key || '—')
  $('#key').textContent=easyOn() && song.capo?'Capo '+song.capo+'ª · '+tone:tone+shape
  $('#key').title='Tom real '+(song.key || 'não informado')+(song.capo?' · forma '+song.shape+' com capo na '+song.capo+'ª casa':'')+' · Ajustar'
  const label=song.label || 'Local'
  $('#about span').textContent=label
  $('#about').dataset.short=label.replace('Simplificada','Simples')
  $('#about').ariaLabel='Versão · '+label
  zoom=read(fontKey(),-4)
  position=typeof anchor==='string' && /^\d+-\d+(?:-\d+)?$/.test(anchor)?anchor:null
  practice.reset(0,keep)
  shine()
  plays.open(song)
  layout()
  piano.load()
  strum.load()
  // Trocar de música fecha o vídeo e esquece a leitura adiante da anterior:
  // nada toca sozinho na música seguinte, e o botão volta a ser Músicas.
  // Trocar de versão ou de tom mantém o vídeo aberto, na mesma música.
  if(shownId!==undefined && shownId!==songId(base)){
    listen.close()
    handheld.reset()
    setTimeout(phoneListen)
  }
  shownId=songId(base)
  listen.load(true)
  document.title=song.name+' · Cifras Note'
}
function problems(item){
  if(!item.raw)return []
  const issues=inspectSong(item).issues
  const primary=base.variants?.find(v=>v.variant==='main')
  if(primary && item.variant.startsWith('simplificada'))issues.push(...compareVersions(primary,item))
  return issues.map(i=>i.detail)
}
function versions(){
  const list=$('#versions')
  list.replaceChildren()
  for(const v of base.variants || [base]){
    const btn=document.createElement('button')
    btn.textContent=v.label
    btn.ariaPressed=String(song.variant===v.variant)
    const detail=document.createElement('small')
    detail.textContent=[v.key,v.capo?'Capo '+v.capo+'ª':v.shape?'Forma '+v.shape:'',new Set(chordList(v)).size+' acordes'].filter(Boolean).join(' · ')
    btn.append(detail)
    btn.onclick=()=>{
      $('#info').close()
      if(song.variant===v.variant)return
      const old=song.sections[practice.index]
      const occurrence=song.sections.slice(0,practice.index).filter(s=>s.title===old.title).length
      const match=v.sections.map((s,i)=>s.title===old.title?i:-1).filter(i=>i>=0)[occurrence]
      write('version:'+songId(base),v.variant)
      select((match ?? 0)+'-0')
    }
    list.append(btn)
  }
  $('#source').textContent=song.id?'Importada por você.':song.adaptada?'Adaptada da cifra do Cifra Club, com acordes mais fáceis.':song.raw?'Cifra local do Cifra Club.':'Guia harmônico com trechos.'
  const issues=problems(source(base))
  if(issues.length)$('#source').append(' Revisar antes de tocar. '+issues.join('. '))
  const link=$('#origin')
  link.hidden=!song.slug
  link.href=song.url || 'https://www.cifraclub.com.br/'+song.slug+'/'
}
$('#about').onclick=()=>{versions();$('#info').showModal()}
const guitar=setupGuitar({getSong:()=>song,getSource:()=>source(base),study:practice.study,change:settings=>{
  write(toneKey(source(base)),settings)
  select(position,true)
},getTone:()=>read('cifras:'+toneKey(source(base)),{}) || {},easy:{on:easyOn,set(value){
  write('easyCapo',value)
  select(position,true)
}}})
function navigate(index){
  position=index+'-0'
  const target=pageFor(position)
  page=target
  show()
  refollow()
  const el=main.querySelector('[data-section="'+index+'"]')
  if(!el)return
  track(el)
  const verse=main.querySelector('.line[data-section="'+index+'"]')
  if(listening && verse)voice.seek(verse)
  else {
    el.classList.add('landed')
    setTimeout(()=>el.classList.remove('landed'),1600)
  }
}
function pageFor(anchor){
  if(!anchor || !/^\d+-\d+(?:-\d+)?$/.test(anchor))return 0
  const find=id=>pages.findLastIndex(p=>p.columns.some(c=>c.querySelector('[data-anchor="'+id+'"]')))
  const exact=find(anchor)
  return exact>=0?exact:Math.max(0,find(anchor.split('-').slice(0,2).join('-')))
}
// Ponto de partida para pouco mais de 2 metros em um MacBook Air. O ajuste
// feito com A− e A+ vale para todas as músicas.
function farSize(){
  const saved=read('cifras:distanceSize',null)
  return Number.isFinite(saved)?saved:Math.round(Math.min(52,innerHeight*.06,innerWidth*.037))
}
function defaultSize(){
  if(innerHeight<=500)return innerHeight<350?16:18
  if(innerWidth<700)return innerHeight<650?18:20
  if(innerWidth<1050)return 24
  return song.raw ? 24 : 34
}
// De longe, afaste o bloco inteiro da borda: um terço do espaço livre à
// esquerda e dois à direita, como na margem clássica de página. Os versos continuam alinhados
// entre si e os acordes, nas sílabas. O verso mais longo limita o recuo,
// para nenhuma linha quebrar por causa dele.
function middle(){
  const col=main.firstChild,range=document.createRange()
  col.style.paddingInline=''
  const box=col.getBoundingClientRect()
  const widths=[...col.querySelectorAll('.line,.chords')].map(el=>{
    range.selectNodeContents(el)
    return Math.max(0,...Array.from(range.getClientRects(),r=>r.right-box.left))
  }).sort((a,b)=>a-b)
  if(!widths.length)return
  const free=Math.max(0,Math.floor(box.width-widths.at(-1)-4))
  const common=widths[Math.floor((widths.length-1)*.8)]
  const height=col.offsetHeight
  let left=Math.min(free,Math.round((box.width-common)/3))
  // Um acorde mais largo que a sílaba ainda pode quebrar a linha. Recue menos.
  for(;left>0;left=left>8?left>>1:0){
    col.style.paddingInline=left+'px '+Math.min(left,free-left)+'px'
    if(col.offsetHeight<=height)return
  }
  col.style.paddingInline=''
}
// Um pouco mais de vinte letras por linha em pé. Deitado, cabem mais versos.
function phoneSize(){
  const side=Math.min(innerWidth,innerHeight)
  return side*(innerWidth>innerHeight?.078:.073)*read('cifras:phoneZoom',1)
}
function layout(){
  const phone=isPhone()
  const [min,max]=phone?[16,72]:distance?[28,88]:[16,44]
  const size=Math.min(max,Math.max(min,phone?phoneSize():distance?farSize():defaultSize()+zoom))
  $('#less').disabled=size===min
  $('#more').disabled=size===max
  document.body.style.setProperty('--size',size+'px')
  const chosen=isolated===null?song:{...song,sections:[{...song.sections[isolated],index:isolated}]}
  pages=distance?scroll(chosen):paginate(chosen,sliding)
  if(distance)pages[0].flow=()=>main.querySelector('[data-anchor="'+position+'"]')
  trail=[...new Set(pages.flatMap(p=>p.columns))].flatMap(c=>[...c.querySelectorAll('[data-anchor]')])
  page=pageFor(position)
  if(phone)handheld.dress(pages[0].columns[0],browse.peek())
  show()
  if(distance){
    if(!phone)middle()
    glide(main.querySelector('[data-anchor="'+position+'"]'),false)
  }
  if(marker)point(trail.find(el=>el.dataset.anchor===marker))
  voice.follow(pages,page,[songId(base),song.variant,isolated].join(':'))
  piano.redraw()
}
function show(carry=null){
  for(const motion of motions)motion.cancel()
  motions=[]
  const current=pages[page]
  main.style.setProperty("--cols",current.columns.length)
  main.replaceChildren(...current.columns)
  if(!position)position=current.start
  const place=main.querySelector('[data-anchor="'+position+'"]') || main.querySelector('[data-anchor]')
  track(place)
  practice.mark()
  footer.hidden=pages.length===1
  footer.classList.toggle('carry',!!carry)
  $('#preview').innerHTML=current.preview || '<b>Fim da cifra</b>'
  if(carry){
    $('#preview').innerHTML='<b>Cantando</b><div class="entry"></div>'
    $('#preview .entry').append(carry.cloneNode(true))
  }
  if(isolated===null && !distance)plays.view(page,pages.length)
  $('output').textContent=(page+1)+' / '+pages.length
  $('#back').disabled=!listening && page===0
  const last=page===pages.length-1
  $('#next').disabled=last && isolated===null && !browse.peek()
  const entry=$('#preview .entry')
  if(entry){
    const preview=$('#preview')
    preview.style.fontSize=''
    let size=parseFloat(getComputedStyle(preview).fontSize)
    const label=preview.querySelector(':scope > b')
    const overflows=()=>preview.scrollHeight>footer.clientHeight-6 ||
      [entry,...entry.children].some(el=>el.clientWidth && el.scrollWidth>el.clientWidth)
    while(overflows() && size>14)preview.style.fontSize=--size+'px'
    if(overflows()){
      entry.classList.add('wrap')
      if(overflows() && label)label.hidden=true
      // Limite só a cópia no rodapé a palavras ou acordes inteiros.
      // Cada passo remove um elemento e a página seguinte permanece intacta.
      while(overflows()){
        const row=entry.lastElementChild
        if(row.matches('.note,.exception,.cue') && row.textContent.includes(' ')){
          row.textContent=row.textContent.slice(0,row.textContent.lastIndexOf(' '))
        }else if(row.childElementCount<=1){
          if(entry.childElementCount===1)break
          row.remove()
        }else{
          row.lastElementChild.remove()
          if(row.lastElementChild.matches('i'))row.lastElementChild.remove()
        }
      }
    }
  }
  if(last && isolated!==null)$('#preview').textContent='Repetir · '+song.sections[isolated].title
  upcoming()
  glide(place,false)
}
function move(by){
  recorder.log('seta',{sentido:by,pagina:page})
  if(distance)return stride(by)
  if(listening && by<0){
    const now=performance.now()
    const twice=now-lastBack<=450
    lastBack=twice ? -Infinity : now
    if(twice && page>0)page--
    position=pages[page].start
    show()
    voice.seek(null,page)
    return
  }
  lastBack=-Infinity
  if(!pages[page+by]){
    if(by>0 && isolated!==null)navigate(isolated)
    else if(by>0 && browse.peek())browse.next()
    return
  }
  const outgoing=sliding && (by>0?pages[page].columns[0]:pages[page].columns.at(-1))
  page+=by
  position=pages[page].start
  show()
  slide(by,pages[page].columns.length>1 && outgoing)
  arrive(main.querySelector('[data-anchor="'+position+'"]'))
  refollow()
  recorder.log('virada',{pagina:page,inicio:position})
}
$('#back').onclick=()=>move(-1)
$('#next').onclick=$('#preview').onclick=e=>{if(!e.target.closest('[data-chord]'))move(1)}
main.onclick=e=>{
  handheld.release()
  if(e.target.closest('[data-chord]') || e.defaultPrevented)return
  const line=e.target.closest('.line')
  // Com o piano aberto, o toque no verso toca a melodia dele.
  if(piano.opened() && line?.dataset.anchor){
    // O verso escolhido vira a posição: ao ir para a Distância, a tela vem nele.
    track(line)
    piano.choose(line)
    return
  }
  if(listening && line){
    lastBack=-Infinity
    voice.seek(line)
    return
  }
  if(distance && line?.dataset.anchor){
    if(line.dataset.anchor===marker)return point()
    point(line)
    track(line)
    glide(line,true)
    return
  }
  // No celular, um esbarrão fora da letra não muda a posição.
  if(!isPhone())move(e.clientX<innerWidth/2?-1:1)
}
// Fechar um painel com o foco dentro dele (Esc ou o ×) devolve o foco ao botão
// que o abriu: senão ele cai no body e quem usa teclado se perde.
for(const [panel,close,opener] of [['#piano','#pianoClose','#pianoOpen'],['#strum','#strumClose','#strumOpen'],['#listen','#listenClose','#listenOpen']]){
  $(close).addEventListener('pointerdown',()=>{$(close).dataset.pointer='1'})
  $(close).addEventListener('click',()=>{
    const inside=$(panel).contains(document.activeElement) && !$(close).dataset.pointer
    delete $(close).dataset.pointer
    if(inside)requestAnimationFrame(()=>$(opener).focus())
  })
}
onkeydown=e=>{
  if($('dialog[open]') || e.altKey || e.metaKey || e.ctrlKey) return
  if(e.defaultPrevented || e.target.closest('input,textarea,select,[contenteditable]'))return
  // Esc fecha primeiro o painel aberto, e só depois sai do Palco.
  if(e.key==='Escape'){
    const panel=piano.opened()?'#pianoClose':strum.opened()?'#strumClose':listen.opened()?'#listenClose':null
    if(panel){e.preventDefault();$(panel).click();return}
    if(document.body.classList.contains('stage')){full.click();return}
  }
  const hot={s:'#map',e:'#practice',f:'#full',n:'#upcoming',d:'#distance',p:'#pianoOpen',o:'#listenOpen',b:'#strumOpen',h:'#goHome',v:'#favorite'}[e.key.toLowerCase()]
  if(hot && !e.repeat){e.preventDefault();$(hot).click();return}
  // O botão desabilitado no limite também segura o atalho.
  const zoomKey={'-':'#less','_':'#less','=':'#more','+':'#more'}[e.key]
  if(zoomKey){e.preventDefault();$(zoomKey).click();return}
  if(e.key==='/'){e.preventDefault();browse.open();return}
  if(e.key===' ' && e.target.matches('button:focus-visible')) return
  if(distance && ['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault()
    leap(e.key==='ArrowUp'?-1:1)
    return
  }
  if([' ','ArrowRight','ArrowLeft','PageUp','PageDown'].includes(e.key)){
    e.preventDefault()
    if(!e.repeat) move(['ArrowLeft','PageUp'].includes(e.key)?-1:1)
  }
}
function resizeFont(step){
  letGo(document.activeElement)
  if(isPhone()){
    write('phoneZoom',Math.round(Math.max(.7,Math.min(1.6,read('cifras:phoneZoom',1)+Math.sign(step)*.1))*10)/10)
    layout()
    return
  }
  if(distance){
    write('distanceSize',Math.max(28,Math.min(88,farSize()+step*2)))
    layout()
    return
  }
  zoom=Math.max(16,Math.min(44,defaultSize()+zoom))+step-defaultSize()
  try{localStorage.setItem(fontKey(),JSON.stringify(zoom))}catch{}
  layout()
}
$('#less').onclick=()=>resizeFont(-2)
$('#more').onclick=()=>resizeFont(2)
const full=$('#full')
let lock
async function wake(){
  if(!navigator.wakeLock || document.hidden || !document.body.classList.contains('stage') && !isPhone())return
  if(lock && !lock.released)return
  // No celular, o pedido se repete a cada toque: a falha não precisa de aviso.
  try{lock=await navigator.wakeLock.request('screen')}catch{if(!isPhone())toast('O sistema não permitiu manter a tela ligada.')}
}
function stage(active){
  if(!active)far(false)
  letGo(full)
  document.body.classList.toggle('stage',active)
  document.body.classList.toggle('compact',active)
  $('#reveal').hidden=!active
  full.innerHTML=icon(active?'exit':'full')
  full.ariaLabel=full.title=active?'Sair do palco (F)':'Modo palco (F)'
  if(active)wake()
  else lock?.release()
  layout()
}
full.onclick=async()=>{
  if(document.body.classList.contains('stage')){
    if(document.fullscreenElement)await document.exitFullscreen()
    else stage(false)
    return
  }
  stage(true)
  try{await document.documentElement.requestFullscreen()}catch{}
}
// O que a Distância ligou sozinha, ela desliga ao sair. O que já estava ligado fica.
let farStage=false, farVoice=false, farWaiting=false
function far(active){
  active=active || isPhone()
  if(!active && distance){
    // A gravação da roda precisa da escuta: com ela ligada, a voz continua.
    // Ela desliga quando a gravação parar.
    if(farVoice && listening){if(recorder.active())recVoice=true;else voice.stop()}
    farStage=farVoice=farWaiting=false
  }
  marker=null
  distance=active
  document.body.classList.toggle('distance',active)
  $('#distance').ariaPressed=String(active)
}
// O modo Distância usa a tela cheia do Palco. Sair do Palco sai dos dois, e
// sair da Distância também sai do Palco quando foi ela que o abriu.
$('#distance').onclick=async()=>{
  letGo($('#distance'))
  if(distance && !isPhone()){
    const owned=farStage
    far(false)
    if(owned && document.body.classList.contains('stage')){
      if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{})
      if(document.body.classList.contains('stage'))stage(false)
    }else layout()
    return
  }
  far(true)
  if(!document.body.classList.contains('stage')){farStage=true;full.click()}
  else layout()
  farListen()
}
// De longe, as mãos estão no violão. A escuta já começa ligada.
// Com o piano ou a batida aberta, o alto-falante confundiria a escuta: ela
// espera o painel fechar e liga nessa hora.
function farListen(){
  if(!distance || listening || !(window.SpeechRecognition || window.webkitSpeechRecognition))return
  farWaiting=piano.opened() || strum.opened()
  if(farWaiting)return
  $('#voice').click()
  farVoice=listening
}
const panelClosed=()=>{if(farWaiting && !piano.opened() && !strum.opened())farListen()}
// Quem está longe não vê o botão mudar: o aviso diz por que a escuta parou.
// Trocar de um painel para o outro mantém a pausa até o último fechar.
let panelPaused=false
function pauseFor(what){
  if(listening){
    voice.stop()
    panelPaused=true
    toast('Escuta pausada enquanto '+what+' toca. Ela volta quando fechar.')
  }
  return panelPaused
}
function resumePanels(){
  if(piano.opened() || strum.opened())return
  if(panelPaused && !listening)$('#voice').click()
  panelPaused=false
}
$('#stageVoice').onclick=()=>{
  letGo($('#stageVoice'))
  $('#voice').click()
}
$('#reveal').onclick=()=>{document.body.classList.toggle('compact');layout()}
document.onfullscreenchange=()=>{if(!document.fullscreenElement && !isPhone())stage(false)}
document.addEventListener('visibilitychange',wake)
let touch
main.addEventListener('touchstart',e=>touch=e.touches.length===1?e.touches[0]:null,{passive:true})
main.addEventListener('touchend',e=>{
  if(isPhone() || !touch || e.target.closest('[data-chord]'))return
  const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY
  if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*2){
    e.preventDefault()
    move(dx<0?1:-1)
  }
  touch=null
},{passive:false})
$('#tools').onclick=()=>$('#options').showModal()
// O microfone fica só com o afinador. Ao fechar, a escuta volta se estava ligada.
setupTuner({
  pause(){
    const active=listening
    if(active)voice.stop()
    return active
  },
  resume:()=>$('#voice').click()
})
// O alto-falante confundiria a escuta da voz. Ela pausa enquanto o piano está aberto.
const piano=setupPiano({
  getSong:()=>song,
  getRows:()=>trail,
  getPosition:()=>position,
  reveal(el){
    const target=pageFor(el.dataset.anchor)
    position=el.dataset.anchor
    if(target!==page){page=target;show()}
    track(el)
    glide(el,true,false)
    if(distance || !pages[page+1])return
    // Da metade da última coluna em diante, o trecho seguinte já aparece,
    // para dar tempo de ler adiante.
    const columns=pages[page].columns,at=columns.findIndex(c=>c.contains(el))
    const lines=at<0?[]:[...columns[at].querySelectorAll('.line')]
    if(at===columns.length-1 && lines.indexOf(el)>=Math.floor(lines.length/2))turnAhead(el)
  },
  tune:guitar.move,toast,
  resize(){
    pianoShown=piano.opened()
    if(pianoShown){listen.close();strum.close()}
    sliding=voiceSliding || pianoShown
    layout()
    panelClosed()
  },
  pause:()=>pauseFor('o piano'),
  resume:resumePanels
})
// O vídeo e o piano não tocam juntos.
const listen=setupListen({getClip:videoOf,getSong:()=>song,getId:()=>songId(base),read,write,tune:guitar.move,isPhone,
  resize(){
    if(listen.opened()){
      if(piano.opened())$('#pianoClose').click()
      strum.close()
    }
    layout()
  }
})
// O aquecimento usa o alto-falante sozinho, e a escuta espera ele fechar.
setupWarmup({
  pause(){
    if(piano.opened())$('#pianoClose').click()
    listen.close()
    strum.close()
    const active=listening
    if(active)voice.stop()
    return active
  },
  resume:()=>{if(!listening)$('#voice').click()}
})
// A batida também toca sozinha.
const strum=setupStrum({getSong:()=>song,toast,
  resize(){
    if(strum.opened()){
      if(piano.opened())$('#pianoClose').click()
      listen.close()
    }
    layout()
    panelClosed()
  },
  pause:()=>pauseFor('a batida'),
  resume:resumePanels
})
const importer=$('#importer'), target=$('#target'), input=$('#text')
// Importar pausa a escuta. Ao fechar, salvando ou não, ela volta.
let importResume=false
importer.addEventListener('close',()=>{
  if(importResume && !listening)$('#voice').click()
  importResume=false
})
$('#add').onclick=()=>{
  $('#options').close()
  importResume=listening
  voice.stop()
  $('#save').reset()
  $('#copy').textContent='Nova versão de '+song.name
  $('#error').textContent=''
  importer.showModal()
}
$('#cancel').onclick=()=>importer.close()
function editable(s){
  return (s.raw && withoutTabs(s.raw)) || s.sections.map(({title,times,chords,lines,note,exception})=>{
    const heading='['+title+(times?' '+times+'x':'')+']'
    return [[heading,chords].filter(Boolean).join(' '),...lines,note,exception].filter(Boolean).join('\n')
  }).join('\n\n')
}
target.onchange=()=>{
  const copy=target.selectedIndex===1
  $('#name').value=copy?song.name:''
  $('#artist').value=copy?song.artist:''
  $('#tone').value=copy?source(base).key || '':''
  $('#base').value=copy?source(base).loop || '':''
  if(!input.value && copy)input.value=editable(source(base))
  else if(!copy && input.value===editable(source(base)))input.value=''
}
$('#file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  try{
    input.value=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    $('#error').textContent=''
    if(!$('#name').value)$('#name').value=file.name.replace(/\.txt$/i,'')
  } catch {$('#error').textContent='Não foi possível ler o arquivo. Cole o texto.'}
}
$('#save').onsubmit=e=>{
  e.preventDefault()
  const name=$('#name').value.trim(),raw=input.value
  const sections=playable(raw)
  if(!name || !sections.length){
    $('#error').textContent='Informe o título e o conteúdo da cifra.'
    return
  }
  const loopInput=$('#base').value.trim()
  if(loopInput && (loopInput.split(/\s+/).length>6 || loopInput.length>32)){
    $('#error').textContent='Use até seis acordes na base. Coloque sequências mais longas na cifra.'
    return
  }
  const copy=target.selectedIndex===1
  const saved=read(library,[])
  const item={id:crypto.randomUUID(),name,artist:$('#artist').value.trim(),key:$('#tone').value.trim(),
    loop:loopInput,version:'Local '+(saved.length+1),raw,sections,slug:copy?song.slug:null}
  try{localStorage.setItem(library,JSON.stringify([...saved,item]))}
  catch{$('#error').textContent='Não foi possível salvar. Confira o espaço e as permissões do navegador.';return}
  item.variant='local'
  item.label='Importada'
  item.variants=[{...item}]
  songs.push(item)
  base=item
  browse.record(item)
  importer.close()
  select()
  const issues=problems(source(base))
  // A importação privada fica nos ajustes da pessoa. Confira cada página aqui,
  // sem escrever o texto no catálogo compartilhado.
  for(const frame of pages){
    main.style.setProperty('--cols',frame.columns.length)
    main.replaceChildren(...frame.columns)
    if(frame.columns.some(c=>!c.childElementCount || c.scrollHeight>c.clientHeight+1 || c.scrollWidth>c.clientWidth+2)){
      issues.push('Confira o enquadramento da página '+(pages.indexOf(frame)+1))
      break
    }
  }
  show()
  if(issues.length)toast('Importada para revisão. '+issues[0])
}
let frame
onresize=()=>{
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(layout)
}
if(read('cifras:version:'+songId(loaded),'').startsWith('simplificada'))await loadExtras(loaded)
if(isPhone())far(true)
select(session.id===songId(base)?session.position:null)
if(link)browse.record(base)
if(landing(link))start.open()
// Ao abrir o app, só liga sozinha se o microfone já foi liberado antes:
// sem toque, o navegador não mostraria o pedido.
else if(isPhone())navigator.permissions?.query({name:'microphone'}).then(p=>{if(p.state==='granted')phoneListen()},()=>{})
loadIndex().then(()=>{strum.load();listen.load(true)})
const storage=setupStorage(toast)
if(!loaded.variants.some(v=>v.variant.startsWith('simplificada')))await loadExtras(loaded)
await fillCatalog(songs,first,done=>{
  browse.refresh(done)
  start.refresh()
  if($('#info').open)versions()
})
upcoming()
start.refresh(true)
document.body.dataset.loaded='true'
storage.prepare(songs)
