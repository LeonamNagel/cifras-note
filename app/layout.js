import {isChord} from './parser.js'

const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
// Na Distância a letra corre sozinha e os versos de fora da tela não aparecem:
// ali o Tab fica só nos controles.
function chordAttr(chord){
  const far=globalThis.document?.body?.classList.contains('distance')
  return ' data-chord="'+chord+'" role="button" tabindex="'+(far?-1:0)+'" title="Ver acorde '+chord+'"'
}
// Divida a sequência em ciclos. Cada volta repetida vale um só trecho com a
// contagem, então "G D C G D C G" vira G D C 2× e G. Nenhum acorde se perde.
export function cycles(chords){
  const cost=[0],from=[]
  for(let end=1;end<=chords.length;end++){
    cost[end]=cost[end-1]+1
    from[end]={size:1,times:1}
    for(let size=1;size*2<=end;size++){
      let times=1
      while((times+1)*size<=end && chords.slice(end-size,end)
        .every((chord,i)=>chord===chords[end-(times+1)*size+i])){
        times++
        const total=cost[end-times*size]+size+1
        // Uma volta curta demais confunde mais do que economiza.
        if(size*times>=4 && total<cost[end]){cost[end]=total;from[end]={size,times}}
      }
    }
  }
  const parts=[]
  for(let end=chords.length;end>0;){
    const {size,times}=from[end]
    const part={chords:chords.slice(end-size,end),times}
    if(times===1 && parts[0]?.times===1)parts[0].chords.unshift(...part.chords)
    else parts.unshift(part)
    end-=size*times
  }
  return parts
}
export function progression(text){
  if(!text)return ''
  const chords=text.trim().split(/\s+/)
  const parts=chords.length<6 ? [{chords,times:1}] : cycles(chords)
  const row=list=>list.map(c=>isChord(c)?'<span'+chordAttr(c)+'>'+c+'</span>':escape(c)).join(' <i>→</i>')
  return '<div class="chords">'+parts.map(({chords,times})=>{
    if(times===1)return row(chords)
    const group=parts.length>1 && chords.length>1
    return (group?'<i>(</i>':'')+row(chords)+(group?'<i>)</i>':'')+
      ' <b class="times" data-size="'+chords.length+'" data-times="'+times+'">'+times+'×</b>'
  }).join(' <i>→</i>')+'</div>'
}
// Linhas seguidas só de acordes contam como uma sequência, para achar as
// voltas que a fonte espalhou em várias linhas.
function rowsOf(section){
  const rows=[]
  let run=section.chords?[section.chords]:[]
  const flush=()=>{
    const all=run.join(' ').trim().split(/\s+/)
    const short=run.length>1 && cycles(all).some(part=>part.times>1)
    rows.push(...(short?[all.join(' ')]:run).map(progression))
    run=[]
  }
  for(const line of section.lines){
    if(line.split(/\s+/).every(isChord))run.push(line)
    else{
      flush()
      rows.push(lyric(line))
    }
  }
  flush()
  return rows
}
function lyric(text){
  if(text.split(/\s+/).every(isChord)) return progression(text)
  const words=text.split(/(\s+)/).map((word,index,tokens)=>{
    if(!word.trim())return word
    const parts=word.split(/(\[[^\]]+\])/g)
    let html=''
    for(let i=0;i<parts.length;i++){
      const token=parts[i]
      if(token.startsWith('[')&&isChord(token.slice(1,-1))){
        const syllable=parts[++i]
        const space=syllable && i===parts.length-1 && tokens[index+2] && !tokens[index+2].includes('[')
        const timing=syllable?'':' beat'
        html+='<span class="change'+timing+(space?' overhang':'')+'"><b'+chordAttr(token.slice(1,-1))+'>'+escape(token.slice(1,-1))+'</b><span>'+escape(syllable || '\u200b')+'</span></span>'
      }else html+=escape(token)
    }
    return '<span class="word">'+html+'</span>'
  })
  return '<div class="line">'+words.join('')+'</div>'
}
export function sectionKind(title){
  if(/pré.?refr/i.test(title))return 'pre'
  if(/refr/i.test(title))return 'chorus'
  if(/intro/i.test(title))return 'intro'
  if(/ponte|interl/i.test(title))return 'bridge'
  if(/solo/i.test(title))return 'solo'
  if(/final|saída/i.test(title))return 'end'
  return 'verse'
}
function sectionBlock(section,index){
  const {title,chords,times,lines,note,exception}=section
  const el=document.createElement('article')
  el.dataset.kind=sectionKind(title)
  const repeat=times ? '<b>'+Number(times)+'×</b>' : ''
  if(!lines.length && !chords && !note && !exception){
    el.innerHTML='<div class="cue">'+escape(title)+repeat+'</div>'
    return el
  }
  const anonymous=/^Estrofe \d+$/.test(title) && !times
  el.innerHTML=(anonymous?'':'<h3 aria-level="2"><span>'+String(index+1).padStart(2,'0')+'</span>'+escape(title)+repeat+'</h3>')+rowsOf(section).join('')
  if(note)el.insertAdjacentHTML('beforeend','<div class="note">'+escape(note)+'</div>')
  if(exception)el.insertAdjacentHTML('beforeend','<div class="exception">'+escape(exception)+'</div>')
  return el
}
const height=el=>el.getBoundingClientRect().height
function column(){
  const el=document.createElement('div')
  el.className='column'
  return el
}

// Cada palavra carrega o acorde, inclusive nas linhas maiores que uma coluna.
function measure(sections,limit){
  const probe=column()
  const main=document.querySelector('main')
  main.replaceChildren(probe)
  const blocks=sections.map((section,i)=>{
    const index=section.index ?? i
    const block=sectionBlock(section,index)
    for(const [row,el] of Array.from(block.children).entries()){
      el.dataset.section=index
      el.dataset.anchor=index+'-'+row
      el.dataset.kind=block.dataset.kind
    }
    return block
  }).filter(block=>block.childElementCount)
  probe.append(...blocks)
  // Reserve a largura do acorde quando ele ultrapassaria a borda da coluna.
  // No celular, a coluna tem recuo: o acorde pode usar metade dele.
  const right=probe.getBoundingClientRect().right-parseFloat(getComputedStyle(probe).paddingRight)/2
  // A quebra de uma palavra pode deslocar outros acordes. Cada passada
  // só retira concessões de largura. Na terceira, reserve a linha inteira.
  for(let pass=0;pass<3;pass++){
    const wide=[]
    let previous
    for(const b of probe.querySelectorAll('.change b')){
      const rect=b.getBoundingClientRect()
      if(rect.right>right+1)wide.push(b)
      if(previous && Math.abs(previous.rect.top-rect.top)<3 && previous.rect.right+1>rect.left)
        wide.push(previous.b)
      previous={b,rect}
    }
    if(!wide.length)break
    for(const b of wide){
      if(pass===2)for(const el of b.closest('.line').querySelectorAll('.overhang'))el.classList.remove('overhang')
      else b.parentElement.classList.remove('overhang')
    }
  }
  // Com zoom alto, um só verso pode ocupar quase toda a página. Ofereça
  // quebras naturais ao paginador sem separar cada palavra do seu acorde.
  const breaks=[]
  for(const line of probe.querySelectorAll('.line,.chords')){
    if(height(line)<limit*.5)continue
    let last
    for(const word of line.querySelectorAll('.word,.chords > [data-chord]')){
      const bottom=word.getBoundingClientRect().bottom
      if(last && bottom-last>5)breaks.push({line,word})
      last=bottom
    }
  }
  for(const {line,word} of breaks.reverse()){
    const tail=line.cloneNode(false)
    if(word.previousElementSibling?.matches('i'))word.previousElementSibling.remove()
    while(line.lastChild!==word)tail.prepend(line.lastChild)
    tail.prepend(word)
    line.after(tail)
  }
  const gap=parseFloat(getComputedStyle(probe).rowGap)
  const units=[]

  function keep(el,continued=false,measuredHeight=height(el)){
    const pickup=el.firstElementChild?.matches('.line:not(:has(.change))')
    const follow=pickup && el.children.length===1 && units.length>0 && !continued
    units.push({el,start:el.firstElementChild.dataset.anchor,height:measuredHeight,continued:continued||follow,pickup})

  }
  const measured=blocks.map(block=>{
    const header=block.querySelector('h3')
    const items=Array.from(block.children).slice(header?1:0)
    return {block,header,items,sizes:items.map(height),total:height(block)}
  })
  for(const {block,header,items,sizes,total} of measured){
    // Meça uma vez e use as linhas como pontos de quebra. O título
    // e o primeiro verso ocupam sempre a mesma unidade.
    if(items.length>1){
      sizes[0]+=total-sizes.reduce((a,b)=>a+b,0)
      if(sizes.every(size=>size<=limit)){
        for(const [i,item] of items.entries()){
          const el=document.createElement('article')
          if(!i && header)el.append(header)
          el.append(item)
          units.push({el,start:el.firstElementChild.dataset.anchor,height:sizes[i],
            continued:i>0,pickup:item.matches('.line:not(:has(.change))') && !el.querySelector('h3'),
            single:i===1 || i===items.length-1})
        }
        continue
      }
    }
    if(total<=limit){keep(block,false,total);continue}
    block.replaceChildren()
    if(header)block.append(header)
    let fragment=block
    function next(){
      keep(fragment)
      fragment=document.createElement('article')
      probe.append(fragment)
    }
    for(const item of items){
      fragment.append(item)
      if(height(fragment)<=limit)continue
      item.remove()
      if(fragment.children.length && (fragment.children.length>1 || fragment.firstChild!==header)) next()
      fragment.append(item)
      if(height(fragment)<=limit)continue
      // Uma linha muito longa pode ocupar mais de uma coluna.
      const tokens=Array.from(item.childNodes)
      item.replaceChildren()
      let row=item
      for(const token of tokens){
        row.append(token)
        if(height(fragment)<=limit)continue
        token.remove()
        if(!row.childNodes.length)row.remove()
        if(fragment.childElementCount && fragment.lastChild!==header)next()
        row=item.cloneNode(false)
        fragment.append(row)
        row.append(token)
      }
    }
    keep(fragment)
  }
  // Cada fragmento da linha precisa de identidade própria para a voz
  // e a retomada, mesmo quando o verso cabe inteiro após girar a tela.
  const fragments=new Map()
  for(const unit of units){
    for(const row of unit.el.children){
      const id=row.dataset.anchor
      const occurrence=fragments.get(id)||0
      if(occurrence)row.dataset.anchor=id+'-'+occurrence
      fragments.set(id,occurrence+1)
    }
    unit.start=unit.el.firstElementChild.dataset.anchor
  }
  return {units,gap}
}
// Escolha quebras que evitem colunas vazias e respeitem as estrofes.
// Uma quebra dentro de uma estrofe só compensa se reduzir a sobra de espaço.
function pack({units,gap},limit){
  const cost=[0],start=[],counts=[0]
  for(let end=1;end<=units.length;end++){
    let used=0
    cost[end]=counts[end]=Infinity
    for(let j=end-1;j>=0;j--){
      used+=units[j].height
      if(used>limit && j<end-1)break
      const empty=1-used/limit
      // Prefira entradas com acorde e evite deixar uma frase solta.
      // Evite empurrar o primeiro verso longo para outra coluna e deixar a abertura vazia.
      const split=units[j].continued ? (units[j].single ? .28 : .1) : 0
      const sparse=used<limit*.46 && end<units.length ? .42 : 0
      const score=cost[j]+sparse+empty*empty*(j===0 ? 2 : 1)+split+(units[j].pickup ? .09 : 0)
      if(counts[j]+1<counts[end] || (counts[j]+1===counts[end] && score<cost[end])){
        counts[end]=counts[j]+1
        start[end]=j
        cost[end]=score
      }
      if(!units[j].continued)used+=gap
    }
  }
  const cols=[]
  for(let end=units.length;end>0;end=start[end])cols.unshift(units.slice(start[end],end))
  return cols
}
function preview(el){
  // Não pule a segunda linha instrumental para buscar uma letra distante.
  const start=el.querySelector(':scope > :not(h3)')
  const chords=start?.matches('.chords')?start.outerHTML:''
  const first=chords?start.nextElementSibling:start
  const title=el.querySelector('h3')?.childNodes[1]?.textContent || 'Continuação'
  return '<b>A seguir · '+escape(title)+'</b><div class="entry">'+chords+(first?.outerHTML || '')+'</div>'
}
function assemble(group){
  const el=column()
  for(const unit of group){
    if(unit.continued && el.lastChild)el.lastChild.append(...unit.el.children)
    else el.append(unit.el)
  }
  return el
}
function prepare(song){
  const main=document.querySelector('main'),footer=document.querySelector('footer')
  const loop=document.querySelector('#loop')
  loop.hidden=!song.loop
  loop.innerHTML=song.loop?'<b>Base</b>'+progression(song.loop):''
  footer.hidden=true
  return {main,footer}
}
// Para ler de longe, a música inteira fica em uma coluna que sobe.
export function scroll(song){
  prepare(song).main.style.setProperty('--cols',1)
  const {units}=measure(song.sections,Infinity)
  return [{start:units[0]?.start || '0-0',columns:[assemble(units)],preview:''}]
}
export function paginate(song,sliding=false,reserveFooter=false){
  const {main,footer}=prepare(song)
  // Com o vídeo aberto ao lado, a cifra tem menos largura.
  const wide=innerWidth-(document.querySelector('#listen:not([hidden])') && innerWidth>=900?Math.min(360,innerWidth*.27):0)
  const maxCols=wide<550?1:wide<1200?2:3
  const choices=maxCols===3?[2,3]:[maxCols]
  if(maxCols===2 && wide<900)choices.push(1)
  let best
  for(const multiple of reserveFooter?[true]:[false,true]){
    footer.hidden=!multiple
    const limit=Math.floor(height(main))
    for(const n of choices){
      main.style.setProperty('--cols',n)
      const data=measure(song.sections,limit)
      const cols=pack(data,limit)
      const count=Math.ceil(cols.length/n)
      const split=cols.filter(group=>group[0].continued).length
      if(!multiple && count>1)continue
      if(!best || count<best.count || (count===best.count && split<best.split)){
        best={cols,count,n,split}
      }
      if(count===1)break
    }
    if(best)break
  }
  const {n,cols}=best
  main.style.setProperty('--cols',n)
  // Janelas vizinhas compartilham os mesmos elementos. Assim a linha
  // cantada mantém a posição vertical e o destaque durante o deslocamento.
  const columns=cols.map(assemble)
  const pages=[]
  for(let i=0;i<cols.length;i+=sliding?1:n){
    const next=columns[i+n]
    pages.push({
      start:cols[i][0].start,
      columns:columns.slice(i,i+n),
      preview:next ? preview(next.firstElementChild) : ''
    })
    if(!next)break
  }
  return pages.length?pages:[{start:"0-0",columns:[column()]}]
}
