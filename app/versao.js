// O app abre do que está guardado no aparelho, sem esperar a rede. A versão
// nova chega em segundo plano. Quem acabou de entrar já passa para ela. Quem
// começou a usar escolhe a hora, para a tela não mudar no meio da música.
const workers=globalThis.navigator?.serviceWorker
const last='versao:troca'
let ready=false,touched=false,notice=null
export function decide({ready,touched,hidden,busy,recent}){
  if(!ready)return 'nada'
  // Se trocar não resolveu agora há pouco, não entre num vaivém.
  if(!recent && (!touched || hidden && !busy))return 'trocar'
  return 'avisar'
}
function change(){
  try{sessionStorage.setItem(last,String(Date.now()))}catch{}
  location.reload()
}
function offer(){
  if(notice)return
  notice=document.createElement('div')
  notice.id='newVersion'
  notice.setAttribute('role','status')
  const now=document.createElement('button'),later=document.createElement('button')
  notice.append('Versão nova pronta',now,later)
  now.textContent='Atualizar'
  now.onclick=change
  later.textContent='×'
  later.ariaLabel='Atualizar depois'
  later.onclick=()=>{notice.hidden=true}
  document.body.append(notice)
}
function settle(){
  let before=0
  try{before=Number(sessionStorage.getItem(last)) || 0}catch{}
  const action=decide({ready,touched,hidden:document.hidden,
    busy:!!document.querySelector('dialog[open]:not(#home)') || document.body.classList.contains('stage'),recent:Date.now()-before<30000})
  if(action==='trocar')change()
  if(action==='avisar')offer()
}
if(workers){
  for(const name of ['pointerdown','keydown','wheel'])addEventListener(name,()=>{touched=true},{capture:true,passive:true})
  // Na primeira visita não havia versão anterior para trocar.
  if(workers.controller)workers.addEventListener('controllerchange',()=>{ready=true;settle()})
  // Recarregar com Cmd+Shift+R traz a versão nova sem guardá-la. Guarde já, ou a
  // próxima abertura volta para a antiga.
  else workers.getRegistration().then(found=>found?.update()).catch(()=>{})
  document.addEventListener('visibilitychange',()=>{
    // O app instalado pode ficar dias aberto. Ao voltar, procure novidade.
    if(document.hidden)settle()
    else workers.getRegistration().then(found=>found?.update()).catch(()=>{})
  })
}
