import {isChord} from './parser.js'

const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function progression(text){
  if(!text)return ''
  return '<div class="chords">'+escape(text).split(/\s+/).join(' <i>→</i>')+'</div>'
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
        html+='<span class="change'+(space?' overhang':'')+'"><b>'+escape(token.slice(1,-1))+'</b><span>'+escape(syllable || '\u200b')+'</span></span>'
      }else html+=escape(token)
    }
    return '<span class="word">'+html+'</span>'
  })
  return '<div class="line">'+words.join('')+'</div>'
}
function sectionBlock(section,index){
  const {title,chords,times,lines,note,exception}=section
  const el=document.createElement('article')
  const repeat=times ? '<b>'+times+'×</b>' : ''
  const anonymous=/^Estrofe \d+$/.test(title) && !times
  el.innerHTML=(anonymous?'':'<h3><span>'+String(index+1).padStart(2,'0')+'</span>'+escape(title)+repeat+'</h3>')+progression(chords)
  for(const line of lines)el.insertAdjacentHTML('beforeend',lyric(line))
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

// As estrofes que cabem inteiras são indivisíveis. Nas maiores, cada
// palavra carrega junto o acorde, inclusive em uma quebra dentro da linha.
function measure(sections,limit){
  const probe=column()
  const main=document.querySelector('main')
  main.replaceChildren(probe)
  let number=0
  const blocks=sections.map(section=>{
    const block=sectionBlock(section,number)
    if(block.querySelector('h3'))number++
    return block
  })
  probe.append(...blocks)
  // Reserve a largura do acorde quando ele ultrapassaria a borda da coluna.
  const right=probe.getBoundingClientRect().right
  const wide=Array.from(probe.querySelectorAll('.overhang b')).filter(b=>
    b.getBoundingClientRect().left+b.scrollWidth>right+1)
  for(const b of wide)b.parentElement.classList.remove('overhang')
  const gap=parseFloat(getComputedStyle(probe).rowGap)
  const units=[]
  let offset=0
  function keep(el,continued=false){
    const pickup=el.firstElementChild?.matches('.line:not(:has(.change))')
    const follow=pickup && el.children.length===1 && units.length>0
    units.push({el,start:offset,height:height(el),continued:continued||follow,pickup})
    offset+=el.textContent.length
  }
  for(const block of blocks){
    // Permita uma virada entre pares de frases se o bloco ocupar quase
    // toda a coluna. As linhas permanecem juntas no mesmo artigo se couberem.
    const rows=Array.from(block.children).filter(el=>el.matches('.line,.chords'))
    if(rows.length>=3 && rows.some(row=>row.matches('.line')) &&
        rows.length===block.children.length-Number(!!block.querySelector('h3')) &&
        height(block)>limit*.55 && rows.every(row=>height(row)<limit*.3)){
      const chunks=[block]
      for(let i=2;i<rows.length;){
        const part=document.createElement('article')
        part.append(...rows.slice(i,rows.length-i===3 ? i+3 : i+2))
        probe.append(part)
        chunks.push(part)
        i+=part.childElementCount
      }
      if(chunks.every(el=>height(el)<=limit)){
        for(const el of chunks)keep(el,el!==block)
        continue
      }
      block.append(...rows)
      chunks.slice(1).forEach(el=>el.remove())
    }
    if(height(block)<=limit){keep(block);continue}
    const header=block.querySelector('h3')
    const items=Array.from(block.children).slice(header?1:0)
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
        next()
        row=item.cloneNode(false)
        fragment.append(row)
        row.append(token)
      }
    }
    keep(fragment)
  }
  return {units,gap}
}
// Escolha quebras que evitem colunas vazias e respeitem as estrofes.
// Uma quebra dentro de uma estrofe só compensa se reduzir a sobra de espaço.
function pack({units,gap},limit){
  const cost=[0],start=[]
  for(let end=1;end<=units.length;end++){
    let used=0
    cost[end]=Infinity
    for(let j=end-1;j>=0;j--){
      used+=units[j].height
      if(used>limit && j<end-1)break
      const empty=1-used/limit
      // Prefira entradas com acorde e evite deixar uma frase solta.
      // Evite empurrar o primeiro verso longo para outra coluna e deixar a abertura vazia.
      const score=cost[j]+1+empty*empty*(j===0 ? 3 : 1)+(units[j].continued ? .12 : 0)+(units[j].pickup ? .18 : 0)
      if(score<cost[end]){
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
  const chords=el.querySelector('h3 + .chords, .chords:first-child')?.outerHTML || ''
  const first=el.querySelector('.line,.note,.exception')
  const title=el.querySelector('h3')?.childNodes[1]?.textContent || 'Continuação'
  return '<b>A seguir · '+escape(title)+'</b><div class="entry">'+chords+(first?.outerHTML || '')+'</div>'
}
export function paginate(song,sliding=false){
  const main=document.querySelector('main'),footer=document.querySelector('footer')
  const loop=document.querySelector('#loop')
  loop.hidden=!song.loop
  loop.innerHTML=song.loop?'<b>Base</b>'+progression(song.loop):''
  footer.hidden=true
  const maxCols=innerWidth<550?1:innerWidth<1200?2:3
  const choices=maxCols===3?[2,3]:[maxCols]
  if(maxCols===2 && innerWidth<900)choices.push(1)
  let best
  for(const multiple of [false,true]){
    footer.hidden=!multiple
    const limit=Math.floor(height(main))
    for(const n of choices){
      main.style.setProperty('--cols',n)
      const data=measure(song.sections,limit)
      const cols=pack(data,limit)
      const count=Math.ceil(cols.length/n)
      if(!multiple && count>1)continue
      if(!best || count<best.count || (count===best.count && data.units.length<best.data.units.length)){
        best={data,cols,count,n,limit}
      }
      if(count===1)break
    }
    if(best)break
  }
  const {n,cols}=best
  main.style.setProperty('--cols',n)
  // Janelas vizinhas compartilham os mesmos elementos. Assim a linha
  // cantada mantém a posição vertical e o destaque durante o deslocamento.
  const columns=cols.map(group=>{
    const el=column()
    for(const unit of group){
      if(unit.continued && el.lastChild)el.lastChild.append(...unit.el.children)
      else el.append(unit.el)
    }
    return el
  })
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
  return pages
}
