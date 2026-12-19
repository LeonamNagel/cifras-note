const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const labels={
  utf8:'UTF-8',copy:'Cópia local',download:'Registro histórico do download',source:'Texto importado',
  structure:'Estrutura',lyrics:'Letra',anchors:'Âncoras',chords:'Acordes',repeats:'Repetições',
  voice:'Busca textual da voz',capo:'Capo e afinação',key:'Tom',transpose:'Transposição',difficulty:'Dificuldade',
  vocal:'Conforto vocal',mobile:'Celular',desktop:'Tablet e computador',transformations:'Versões na tela',navigation:'Navegação'
}
function render({at,summary:s,records},captures){
  const list=records.slice().sort((a,b)=>b.issues.length-a.issues.length)
  const cards=list.map(r=>{
    const shots=captures.filter(c=>c.slug===r.slug && c.variant===r.variant).map(c=>
      '<a href="'+escape(c.file)+'">'+escape(c.screen)+' · pág. '+c.page+'</a>')
    const issues=r.issues.map(i=>'<li>'+escape([i.screen,i.page?'pág. '+i.page:'',i.detail||i.code].filter(Boolean).join(' · '))+'</li>')
    const checks=Object.entries(r.checks).map(([name,state])=>'<li>'+escape(labels[name]||name)+' · '+escape(state)+'</li>')
    const version=r.variant==='main'?'principal':r.variant==='guide'?'guia curto':r.variant
    const title=[r.artist,r.name||r.file,version].filter(Boolean).join(' · ')
    const tip=r.recommendation
    const metrics=r.metrics
    return '<details><summary>'+escape(title)+'<small>'+escape(r.status)+'</small></summary>'+
      '<ul>'+issues.join('')+'</ul>'+shots.join(' ')+
      '<p>'+r.pages+' páginas medidas'+(metrics?' · '+metrics.chords+' acordes · '+metrics.anchors+' âncoras · '+metrics.sections+' seções':'')+'</p>'+
      (tip?'<p>Alternativa mecânica no mesmo tom · forma '+escape(tip.shape)+' · '+(tip.capo?'capo '+tip.capo+'ª casa':'sem capo')+'</p>':'')+
      '<ul class="checks">'+checks.join('')+'</ul></details>'
  })
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Cifras Note · Auditoria</title><style>
  body{background:#101113;color:#f5f4ef;font:16px/1.55 system-ui;max-width:940px;margin:4vh auto;padding:0 4vw}
  h1,a,small{color:#ffbe55}summary{cursor:pointer;font-weight:650}small{display:block;font-size:12px}
  details{border-top:1px solid #48484c;padding:12px 0}p,.checks{color:#c9c9ce}.checks{columns:2 300px}
  </style><h1>Cifras Note · Auditoria</h1><p>${escape(new Date(at).toLocaleString('pt-BR'))} · ${s.songs} músicas · ${s.sources} versões · ${s.guides} guias curtos</p>
  <strong>${s.pages} páginas em ${s.configurations} configurações · ${s.technicallyPassed} versões sem falha técnica</strong>
  <p>${s.musicReviews} músicas para revisão musical. ${s.unverifiedHistory} versões sem comprovação histórica do download. A comparação usa os arquivos locais. A busca textual não mede o canto nem a resposta ao violão.</p>
  <p><a href="relatorio.json">Dados por versão</a> · <a href="telas.json">Medições por tela</a> · <a href="testes.txt">Regressões</a></p>
  ${cards.join('')}</html>`
}
module.exports={render}
