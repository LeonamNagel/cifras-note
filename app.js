import {createLibrary} from './library.js'
import {songs as guias} from './songs.js'
import {repertorio} from './repertorio.js'
import {parse,withoutTabs} from './parser.js'
import {createVoice} from './voice.js'
import {paginate} from './layout.js'

const $ = selector => document.querySelector(selector)
const icons = {
  search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',left:'M20 12H4m7-7-7 7 7 7',right:'M4 12h16m-7-7 7 7-7 7',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
  full:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  exit:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  plus:'M4 12h16M12 4v16',
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
function read(key, fallback){
  try {return JSON.parse(localStorage.getItem(key)) ?? fallback}
  catch {return fallback}
}
const library = 'cifras:library'
// Carregue as cifras em lotes pequenos para o servidor local.
async function carregar(item){
  try{
    const resposta=await fetch('./cifras/'+item.slug.replace('/','--')+'.txt')
    if(!resposta.ok)throw new Error('HTTP '+resposta.status)
    const raw=await resposta.text()
    const sections=parse(raw)
    if(!sections.some(s=>s.chords || s.lines.some(line=>/\[[A-G]/.test(line))))throw new Error('Sem acordes')
    const completa={...item,raw,sections,loop:''}
    return item.sections ? {...item,completa} : completa
  }catch(erro){
    console.warn('Não foi possível abrir a cifra de '+item.name,erro)
    return item.sections ? item : null
  }
}
const catalogo=[...guias,...repertorio]
const songs=[]
for(let i=0;i<catalogo.length;i+=5){
  const lote=await Promise.all(catalogo.slice(i,i+5).map(carregar))
  songs.push(...lote.filter(Boolean))
}
for(const saved of read(library,[])){
  const sections=saved.raw ? parse(saved.raw) : saved.sections
  if(sections.length)songs.push({...saved,sections})
}
const picker = $('#songs')
let base=songs[0]
const browse=createLibrary(songs,read,item=>{
  base=item
  select()
})
picker.onclick=browse.open
let song, pages, page, position, zoom
const main=$('main'), footer=$('footer')
const fontKey=()=> 'cifras:font:'+(song.id || song.slug)
let sliding=false, listening=false, lastBack=-Infinity
const voice=createVoice({
  onActive(active){
    listening=active
    lastBack=-Infinity
    main.classList.toggle('listening',active)
    const back=$('#back')
    back.disabled=!active && page===0
    back.title=back.ariaLabel=active?'Reiniciar página · duas vezes para voltar':'Voltar'
  },
  setMode(active){
    if(sliding===active)return
    sliding=active
    layout()
  },
  advance(line){
    lastBack=-Infinity
    const current=pages[page]
    if(!pages[page+1])return
    const outgoing=current.columns[0]
    const single=current.columns.length===1
    const step=single?0:current.columns[1].offsetLeft-outgoing.offsetLeft
    page++
    position=pages[page].start
    show(single?line:null)
    if(single || matchMedia('(prefers-reduced-motion: reduce)').matches)return
    // Conserve a coluna que está saindo apenas durante a animação.
    const ghost=outgoing.cloneNode(true)
    ghost.classList.add('outgoing')
    ghost.setAttribute('aria-hidden','true')
    ghost.style.width=main.firstChild.offsetWidth+'px'
    ghost.style.left=-step+'px'
    main.append(ghost)
    for(const col of main.children){
      const motion=col.animate([{transform:'translateX('+step+'px)'},{transform:'translateX(0)'}],
        {duration:240,easing:'ease-out'})
      if(col===ghost)motion.onfinish=()=>ghost.remove()
    }
  },
  clearCarry(){
    if(footer.classList.contains('carry'))show()
  }
})
function select(){
  lastBack=-Infinity
  song=base.completa && !base.resumo ? base.completa : base
  $('#toggle').hidden=!base.completa
  $('#toggle').textContent=base.resumo?'Abrir cifra completa':'Abrir guia curto'
  picker.blur()
  document.activeElement.blur()
  $('#title').textContent=song.name
  const artist=document.createElement('small')
  artist.textContent=song.artist || 'Minha cifra'
  $('#title').append(artist)
  $('#key').textContent=song.key ? 'Tom '+song.key : ''
  $('#about span').textContent=song.id?'Local':song.raw?'Completa':'Trechos'
  $('#source').textContent=song.id?'Versão importada neste navegador.':song.raw?'Cifra do Cifra Club armazenada neste Mac.':'Guia simplificado com trechos.'
  if(song.shape)$('#source').textContent+=' Forma de '+song.shape+'.'+(song.capo?' Capotraste na '+song.capo+'ª casa.':' Confira a afinação na cifra original.')
  $('a').hidden=!song.slug
  $('a').href='https://www.cifraclub.com.br/'+song.slug+'/'
  // Duas reduções de 2 px por padrão, sem somar aos ajustes já salvos.
  zoom=read(fontKey(),-4)
  position=0
  layout()
}
$('#toggle').onclick=()=>{
  base.resumo=!base.resumo
  $('#info').close()
  select()
}
function defaultSize(){
  if(innerHeight<=500)return innerHeight<350?16:18
  if(innerWidth<700)return innerHeight<650?18:20
  if(innerWidth<1050)return 24
  return song.raw ? 24 : 34
}
function layout(){
  const base=defaultSize()
  const size=Math.min(44,Math.max(16,base+zoom))
  $('#less').disabled=size===16
  $('#more').disabled=size===44
  document.body.style.setProperty('--size',size+'px')
  pages=paginate(song,sliding)
  page=Math.max(0,pages.findLastIndex(p=>p.start<=position))
  show()
  voice.follow(pages,page)
}
function show(carry=null){
  const current=pages[page]
  main.style.setProperty("--cols",current.columns.length)
  main.replaceChildren(...current.columns)
  footer.hidden=pages.length===1
  footer.classList.toggle('carry',!!carry)
  $('#preview').innerHTML=current.preview || '<b>Fim da cifra</b>'
  if(carry){
    $('#preview').innerHTML='<b>Cantando</b><div class="entry"></div>'
    $('#preview .entry').append(carry.cloneNode(true))
  }
  const entry=$('#preview .entry')
  if(entry){
    const preview=$('#preview')
    preview.style.fontSize=''
    let size=parseFloat(getComputedStyle(preview).fontSize)
    const overflows=()=>[entry,...entry.children].some(el=>el.scrollWidth>el.clientWidth+1)
    while(overflows() && size>14)preview.style.fontSize=--size+'px'
  }
  $('output').textContent=(page+1)+' / '+pages.length
  $('#back').disabled=!listening && page===0
  $('#next').disabled=page===pages.length-1
}
function move(by){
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
  if(!pages[page+by]) return
  page+=by
  position=pages[page].start
  show()
  voice.follow(pages,page)
}
$('#back').onclick=()=>move(-1)
$('#next').onclick=$('#preview').onclick=()=>move(1)
main.onclick=e=>{
  const line=e.target.closest('.line')
  if(listening && line){
    lastBack=-Infinity
    voice.seek(line)
    return
  }
  move(e.clientX<innerWidth/2?-1:1)
}
onkeydown=e=>{
  if($('dialog[open]') || e.altKey || e.metaKey || e.ctrlKey) return
  if(e.key==='/'){e.preventDefault();browse.open();return}
  if(e.key===' ' && e.target.matches('button:focus-visible')) return
  if([' ','ArrowRight','ArrowLeft'].includes(e.key)){
    e.preventDefault()
    if(!e.repeat) move(e.key==='ArrowLeft'?-1:1)
  }
}
function resizeFont(step){
  document.activeElement.blur()
  zoom=Math.max(16,Math.min(44,defaultSize()+zoom))+step-defaultSize()
  try{localStorage.setItem(fontKey(),JSON.stringify(zoom))}catch{}
  layout()
}
$('#less').onclick=()=>resizeFont(-2)
$('#more').onclick=()=>resizeFont(2)
$('#about').onclick=()=>{voice.stop();$('#info').showModal()}
const full=$('#full')
function updateFull(){
  full.blur()
  const active=document.fullscreenElement || document.body.classList.contains('focus')
  full.innerHTML=icon(active?'exit':'full')
  full.ariaLabel=active?'Sair da tela cheia':'Tela cheia'
  layout()
}
full.onclick=async()=>{
  if(document.fullscreenElement) return document.exitFullscreen()
  if(!document.body.classList.contains('focus')){
    try { await document.documentElement.requestFullscreen(); return } catch {}
  }
  document.body.classList.toggle('focus')
  updateFull()
}
document.onfullscreenchange=updateFull

const importer=$('#importer'), target=$('#target'), input=$('#text')
$('#add').onclick=()=>{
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
  $('#tone').value=copy?song.key:''
  $('#base').value=copy?song.loop || '':''
  if(!input.value && copy)input.value=editable(song)
  else if(!copy && input.value===editable(song))input.value=''
}
$('#file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  try{
    input.value=await file.text()
    if(!$('#name').value)$('#name').value=file.name.replace(/\.txt$/i,'')
  } catch {$('#error').textContent='Não foi possível ler o arquivo. Cole o texto.'}
}
$('#save').onsubmit=e=>{
  e.preventDefault()
  const name=$('#name').value.trim(),raw=input.value
  const sections=parse(raw)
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
  songs.push(item)
  base=item
  browse.record(item)
  importer.close()
  select()
}
let frame
onresize=()=>{
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(layout)
}
select()
