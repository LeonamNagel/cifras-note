import {isChord,withoutTabs} from './nucleo/parser.js'

const label=/^(?:intro(?:dução)?|refrão|pré[- ]?refrão|chorus|verso|estrofe|ponte|bridge|solo|interlúdio|final|outro|base|riff|dedilhado|tab(?:latura)?|repete|repetir|(?:primeira|segunda|terceira) parte)(?:\s*\d+)?\s*(?::|$)/i
const note=/^(?:\(?\s*(?:repete|repetir|volta|solo|intro|final|pausa|passagem|capo(?:traste)?|afinação|obs\.?:?)\b[^)]*\)?|parte \d+.*|\W*guitarra ?\d.*|.*-{3}.*|\(?\d+\s*x\)?)$/i

// segments: pedaços de texto na ordem da página, com os acordes marcados.
// As posições devolvidas contam caracteres desse texto inteiro.
export function readRows(segments){
  let text='',lyrics=''
  for(const part of segments){
    text+=part.text
    lyrics+=part.chord?part.text.replace(/[^\n]/g,' '):part.text
  }
  const clean=value=>value.replace(/[\u200b\ufeff]/g,'').trim()
  const kept=new Set(withoutTabs(text.replace(/[\u200b\ufeff]/g,'')).split('\n').map(clean))
  const rows=[]
  let at=0,kind='verse'
  for(const line of lyrics.split('\n')){
    const start=at
    at+=line.length+1
    const head=clean(line).match(/^\[([^\]]+)\]/)
    const title=head?.[1] || clean(line).match(label)?.[0]
    if(title)kind=/refrão|chorus/i.test(title)?'chorus':'verse'
    if(!kept.has(clean(text.slice(start,start+line.length))))continue
    // Um título pode dividir a linha com o primeiro verso.
    let offset=line.length-line.replace(/^[\s\u200b\ufeff]*(?:\[[^\]]*\])?[\s\u200b\ufeff]*/,'').length
    const body=line.slice(offset).replace(/\s*(?:\(\d+\s*[x×]\)|\|(?:\s*\d+\s*[x×])?)\s*$/i,'').trimEnd()
    if(!/\p{L}/u.test(body) || label.test(body) || note.test(body))continue
    if(body.split(/\s+/).every(isChord))continue
    rows.push({text:body,start:start+offset,end:start+offset+body.length,kind})
  }
  return rows
}

const portuguese=new Set('que não nao eu você voce de do da um uma pra para meu minha com se é por mas em no na os as quando tudo mais'.split(' '))
const english=new Set("the you and i to my it in me is of that your i'm don't all be on we for with so but when can just know".split(' '))
export function detectLanguage(lines){
  let balance=0
  for(const word of lines.join(' ').toLowerCase().replaceAll('’',"'").match(/[\p{L}']+/gu) || []){
    if(portuguese.has(word))balance--
    if(english.has(word))balance++
  }
  return balance>0?'en-US':'pt-BR'
}

// Liga cada verso ao trecho da página em que ele aparece.
export function readPage(pre){
  const walker=document.createTreeWalker(pre,NodeFilter.SHOW_TEXT),nodes=[]
  let at=0
  while(walker.nextNode()){
    const node=walker.currentNode
    nodes.push({node,at,text:node.data,chord:!!node.parentElement.closest('b')})
    at+=node.data.length
  }
  const point=offset=>{
    const found=nodes.findLast(entry=>entry.at<=offset)
    return [found.node,Math.min(offset-found.at,found.node.data.length)]
  }
  return readRows(nodes).map(row=>{
    const range=new Range()
    range.setStart(...point(row.start))
    range.setEnd(...point(row.end))
    return {...row,range}
  })
}
