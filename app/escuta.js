// Diferenças da escuta no celular. O Android costuma mandar a mesma fala várias
// vezes, cada vez maior e já marcada como final, com confiança zero. Sem juntar
// essas cópias, a posição avançaria com palavras repetidas.
const agent=globalThis.navigator?.userAgent || ''
export const android=/Android/i.test(agent)
export const mobile=android || /iPhone|iPad|iPod/i.test(agent)

export function settled(results){
  const out=[]
  const result=(transcript,confidence,isFinal)=>Object.assign([{transcript,confidence}],{isFinal})
  for(const item of results){
    const {transcript,confidence}=item[0]
    const sure=item.isFinal && confidence>0
    let text=transcript.trim()
    if(!text)continue
    // A versão certa substitui os rascunhos que vieram antes dela.
    if(sure)while(out.length && !out.at(-1).isFinal)out.pop()
    const continues=before=>before && (text.toLowerCase()+' ').startsWith(before.toLowerCase()+' ')
    const sureText=out.findLast(r=>r.isFinal)?.[0].transcript
    if(continues(sureText)){
      text=text.slice(sureText.length).trim()
      if(!text)continue
    }
    if(out.length && !out.at(-1).isFinal && continues(out.at(-1)[0].transcript))out.pop()
    out.push(result(text,confidence,sure))
  }
  return out
}
