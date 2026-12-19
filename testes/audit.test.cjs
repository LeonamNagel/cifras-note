const test=require('node:test')
const assert=require('node:assert/strict')
const {classify}=require('../ferramentas/audit.cjs')
const {render}=require('../ferramentas/audit-report.cjs')

test('uma dúvida ou erro impede aprovação mesmo com reparo anterior',()=>{
  const record={checks:{vocal:'PENDENTE'},issues:[],corrections:['refluxo-previa']}
  assert.equal(classify(record),'AGUARDANDO VALIDAÇÃO VOCAL')
  record.issues.push({severity:'review'})
  assert.equal(classify(record),'NECESSITA REVISÃO MUSICAL')
  record.issues.push({severity:'error'})
  assert.equal(classify(record),'REPROVADA TECNICAMENTE')
})
test('o relatório não executa texto de diagnóstico nem omite a página da falha',()=>{
  const html=render({summary:{},records:[{issues:[{detail:'<script>',page:3}],checks:{}}]},[])
  assert(!html.includes('<script>'))
  assert(html.includes('pág. 3 · &lt;script&gt;'))
})
