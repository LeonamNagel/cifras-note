import {positions,suggestions,transpose} from './harmony.js'

function diagram({frets,fingers,barre,first},capo){
  const start=Math.max(...frets)<=5?1:first
  const x=i=>32+i*27
  const y=n=>39+(n-start)*26
  const marks=[]
  const description=frets.map((n,i)=>n<0?'abafada':n===0?'solta':
    'casa '+(n+capo)+', dedo '+fingers[i]).join(' · ')
  marks.push('<title>Da sexta à primeira corda · '+description+'</title>')
  for(let i=0;i<=5;i++){
    const top=26+i*26
    marks.push('<path d="M32 '+top+'h135" stroke-width="'+(i===0&&start===1?4:1)+'"/>')
    if(i<5)marks.push('<text x="12" y="'+y(i+start)+'">'+(capo+start+i)+'</text>')
    marks.push('<path d="M'+x(i)+' 26v130" stroke-width="'+(2-i*.22)+'"/>')
    if(frets[i]<=0)marks.push('<text class="ring" x="'+x(i)+'" y="10">'+(frets[i]?'×':'○')+'</text>')
  }
  if(barre)marks.push('<path class="bar" d="M'+x(barre.from)+' '+y(barre.fret)+'H'+x(barre.to)+'"/>')
  frets.forEach((n,i)=>{
    if(n<1)return
    marks.push('<circle cx="'+x(i)+'" cy="'+y(n)+'" r="10"/><text class="digit" x="'+x(i)+'" y="'+y(n)+'">'+fingers[i]+'</text>')
  })
  return '<svg viewBox="0 0 188 161" role="img">'+marks.join('')+'</svg>'
}

function capoLabel(n){
  return n?n+'ª casa':'Sem capo'
}

export function setupGuitar({getSong,getSource,getTone,change,study,easy}){
  const key=document.querySelector('#key')
  const tuning=document.createElement('dialog')
  tuning.id='tuning'
  tuning.setAttribute('aria-labelledby','tune-title')
  tuning.innerHTML=`
    <div class="tune-head"><h2 id="tune-title">Tom e capotraste</h2><button aria-label="Fechar ajustes">×</button></div>
    <label class="tune-easy"><input type="checkbox" id="easyCapo"><span>Capo fácil<small>Em todas as músicas, usa o capo que deixa os acordes mais simples.</small></span></label>
    <div class="tune-step"><button aria-label="Baixar um semitom">−</button>
      <div aria-live="polite"><small>Tom real</small><b></b><small></small></div>
      <button aria-label="Subir um semitom">+</button></div>
    <div class="tune-row"><label for="capo">Capotraste</label><select id="capo"></select></div>
    <div class="tune-row">Forma tocada<b></b></div>
    <p class="tune-offset"></p>
    <div class="tune-suggest"></div>
    <div class="tune-foot"><button>Restaurar original</button><button>Pronto</button></div>`
  const find=s=>tuning.querySelector(s)
  const capo=find('select')
  for(let n=0;n<10;n++)capo.add(new Option(capoLabel(n),n))
  function render(){
    const song=getSong()
    // Mostra o caminho mais curto: um abaixo é "−1", não "+11".
    const shift=((song.shift%12)+18)%12-6
    find('.tune-step b').textContent=song.key||'—'
    find('.tune-step small:last-child').textContent=shift?
      (shift>0?'+':'−')+Math.abs(shift)+(Math.abs(shift)===1?' semitom':' semitons'):'Tom original'
    find('.tune-row b').textContent=song.shape||'Tom não informado'
    capo.value=song.capo
    const warning=find('.tune-offset')
    warning.hidden=!song.specialTuning&&!song.tuningOffset&&!/afinação\s*:/i.test(song.raw||'')
    warning.textContent=song.specialTuning?'Afinação da fonte · '+song.specialTuning+' · Diagramas para afinação padrão.':song.tuning===-3?
      'Afine todas as cordas um tom e meio abaixo da afinação padrão.':song.tuning===-2?
      'Afine todas as cordas um tom abaixo da afinação padrão.':song.tuning===-1?
      'Afine todas as cordas meio tom abaixo da afinação padrão.':song.tuningOffset?
      'A forma da fonte difere do tom real em '+Math.abs(song.tuningOffset)+' semitom. Confira a afinação original.':
      'A fonte indica outra afinação. Os diagramas usam a afinação padrão.'
    const tips=find('.tune-suggest')
    tips.replaceChildren()
    find('#easyCapo').checked=easy.on()
    if(easy.on()){
      easyTips(song,tips)
      return
    }
    const options=song.specialTuning?[]:suggestions(song)
    if(options.length)tips.append('Posições mais simples no mesmo tom')
    for(const option of options){
      const button=document.createElement('button')
      button.textContent=[capoLabel(option.capo),option.shape?'Forma de '+option.shape:'',
        option.bars?option.bars+(option.bars===1?' pestana':' pestanas'):'Sem pestanas'].filter(Boolean).join(' · ')
      button.onclick=()=>update(shift,option.capo)
      tips.append(button)
    }
  }
  function easyTips(song,tips){
    if(getTone().manual){
      tips.append('Nesta música, o capo foi escolhido por você.')
      const back=document.createElement('button')
      back.textContent='Voltar ao Capo fácil'
      back.onclick=()=>move(song.shift)
      tips.append(back)
    }else if(song.specialTuning)tips.append('Esta música usa outra afinação. O Capo fácil não muda nada nela.')
    else if(!song.capo)tips.append('Sem capo já é o jeito mais simples que o app encontrou.')
    if(song.capo && song.shape && song.key)tips.append(
      node('Quem tocar sem capo na roda toca em '+song.key+'. Os nomes dos acordes não são os mesmos.'))
  }
  function node(text){
    const p=document.createElement('p')
    p.textContent=text
    return p
  }
  function update(shift,capo){
    change({shift:shift%12,capo,...easy.on() && {manual:true}})
    render()
  }
  // Mudar o tom recalcula o Capo fácil e não mexe no capo guardado de antes.
  function move(shift){
    if(!easy.on())return update(shift,getSong().capo)
    change({shift:shift%12,capo:getTone().manual?getSource().capo||0:getTone().capo ?? (getSource().capo||0)})
    render()
  }
  find('#easyCapo').onchange=e=>{
    easy.set(e.target.checked)
    render()
  }
  key.onclick=()=>{
    closeDiagram()
    render()
    tuning.showModal()
  }
  find('.tune-head button').onclick=find('.tune-foot button:last-child').onclick=()=>tuning.close()
  find('.tune-foot button:first-child').onclick=()=>{
    change({shift:0,capo:getSource().capo||0})
    render()
  }
  find('.tune-step button:first-child').onclick=()=>move(getSong().shift-1)
  find('.tune-step button:last-child').onclick=()=>move(getSong().shift+1)
  capo.onchange=()=>update(getSong().shift,Number(capo.value))

  const popup=document.createElement('div')
  popup.id='fretboard'
  popup.hidden=true
  popup.setAttribute('role','group')
  popup.setAttribute('aria-labelledby','grip-title')
  popup.innerHTML=`
    <div class="tune-head"><b id="grip-title"></b><small></small><button aria-label="Fechar acorde">×</button></div>
    <div class="drawing"></div>
    <div class="grip-nav"><button aria-label="Posição anterior">‹</button><span aria-live="polite"></span><button aria-label="Próxima posição">›</button></div>
    <div class="grip-hint"></div><button class="grip-study">Marcar para ensaio</button>`
  document.body.append(tuning,popup)
  const get=s=>popup.querySelector(s)
  let anchor,index,list,chord,timeout,pinned
  function closeDiagram(){
    clearTimeout(timeout)
    if(popup.contains(document.activeElement))anchor?.focus({preventScroll:true})
    popup.hidden=true
    anchor=null
    pinned=false
  }
  function place(){
    const {top,bottom,left,width}=anchor.getBoundingClientRect()
    const w=popup.offsetWidth,h=popup.offsetHeight
    const above=top>h+14,beside=!above&&bottom+h+14>innerHeight
    const horizontal=beside?(left>w+16?left-w-10:left+width+10):left+(width-w)/2
    const vertical=beside?(top-h/2):above?top-h-9:bottom+9
    popup.style.left=Math.max(6,Math.min(horizontal,innerWidth-w-6))+'px'
    popup.style.top=Math.max(6,Math.min(vertical,innerHeight-h-6))+'px'
  }
  // Aberto só com o mouse, o desenho não fica para trás quando a letra anda.
  function stay(el,from){
    if(anchor!==el || pinned)return
    const {left,top}=el.getBoundingClientRect()
    if(!el.isConnected || Math.abs(left-from.left)>3 || Math.abs(top-from.top)>3)return closeDiagram()
    requestAnimationFrame(()=>stay(el,from))
  }
  function draw(){
    const song=getSong()
    const shape=list[index]
    get('#grip-title').textContent=chord
    const real=transpose(chord,song.capo+song.tuningOffset)
    get('.tune-head small').textContent=song.specialTuning?'Diagrama em afinação padrão':real!==chord?'Soa '+real:''
    get('.drawing').innerHTML=shape?diagram(shape,song.capo):'Sem posição verificada'
    get('.grip-nav').hidden=list.length<2
    get('.grip-nav span').textContent='Posição '+(index+1)+' de '+list.length
    get('.grip-hint').textContent=[shape?.omitted?'Sem a '+shape.omitted:'',shape?.barre?'Pestana':'',song.capo?'Capo '+song.capo+'ª':'',
      '○ solta','× abafada'].filter(Boolean).join(' · ')
    place()
  }
  function show(el,lock){
    clearTimeout(timeout)
    if(anchor===el){pinned ||= lock;return}
    anchor=el
    pinned=lock
    chord=el.dataset.chord
    const near=[...(el.closest('.line,.chords')?.querySelectorAll('[data-chord]') || [])]
    list=positions(chord,getSong(),near[near.indexOf(el)-1]?.dataset.chord)
    index=0
    const host=el.closest('dialog') || document.body
    if(popup.parentNode!==host)host.append(popup)
    popup.hidden=false
    get('.grip-study').hidden=!study
    const marked=[...document.querySelectorAll('main .study[data-chord]')].some(c=>c.dataset.chord===chord)
    get('.grip-study').textContent=marked?'Remover do ensaio':'Marcar para ensaio'
    draw()
    if(!lock)stay(el,el.getBoundingClientRect())
  }
  get('.tune-head button').onclick=closeDiagram
  get('.grip-study').onclick=()=>{
    const marked=study(chord)
    get('.grip-study').textContent=marked===false?'Marcar para ensaio':'Remover do ensaio'
  }
  get('.grip-nav button:first-child').onclick=()=>{index=(index+list.length-1)%list.length;draw()}
  get('.grip-nav button:last-child').onclick=()=>{index=(index+1)%list.length;draw()}

  // Quando a letra rola, o navegador avisa que o mouse entrou no acorde que
  // passou embaixo dele. Só conta se o mouse andou de verdade.
  let mouse='',pointed=null
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return
    const place=e.screenX+','+e.screenY
    if(place===mouse)return
    mouse=place
    const el=e.target.closest?.('[data-chord]')
    if(el!==pointed){
      pointed?.classList.remove('pointed')
      pointed=el
      el?.classList.add('pointed')
    }
    if(pinned)return
    if(el){
      clearTimeout(timeout)
      show(el,false)
    }else if(popup.contains(e.target))clearTimeout(timeout)
  })
  document.addEventListener('pointerout',e=>{
    if(pointed?.contains(e.target)){
      pointed.classList.remove('pointed')
      pointed=null
    }
    if(!anchor||pinned)return
    if(anchor.contains(e.target)||popup.contains(e.target)){
      clearTimeout(timeout)
      timeout=setTimeout(closeDiagram,220)
    }
  })
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-chord]')
    if(el){
      e.stopPropagation()
      if(anchor===el&&pinned)closeDiagram()
      else show(el,true)
    }else if(!popup.contains(e.target))closeDiagram()
  },true)
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&anchor){
      e.preventDefault()
      e.stopPropagation()
      closeDiagram()
      return
    }
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-chord]')){
      e.preventDefault()
      e.stopPropagation()
      show(e.target,true)
      get('.tune-head button').focus()
    }
  },true)
  window.addEventListener('resize',closeDiagram)
  document.addEventListener('close',e=>{
    if(anchor&&e.target.contains(anchor))closeDiagram()
  },true)
  new MutationObserver(()=>{
    if(anchor&&!anchor.isConnected)closeDiagram()
  }).observe(document.querySelector('main'),{childList:true})
  return {move:by=>move(getSong().shift+by)}
}
