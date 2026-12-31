// Script clássico no head: roda antes da primeira pintura para a tela não piscar.
// A chave usa JSON, como as demais "cifras:", para entrar no backup.
(()=>{
  const key='cifras:theme'
  const bars={dark:'#161719',light:'#f1ece1'}
  // O ícone mostra o tema para onde o toque leva. A lua é cheia para
  // não se confundir com a do Modo Luau.
  const icons={
    light:'<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
    dark:'<path fill="currentColor" d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>'
  }
  const buttons=()=>document.querySelectorAll('#theme,#stageTheme')
  // O celular tem luz própria: escura, âmbar ou clara, sem mudar a do computador.
  const lightKey='cifras:phoneLight'
  const handheld=globalThis.matchMedia?.('(pointer:coarse) and (max-width:599px),(pointer:coarse) and (max-height:499px)')
  const saved=name=>{try{return JSON.parse(localStorage.getItem(name))}catch{return null}}
  let theme=saved(key)==='light'?'light':'dark'
  function choose(){
    const data=document.documentElement.dataset
    if(handheld?.matches){
      data.phone=['amber','light'].includes(saved(lightKey))?saved(lightKey):'dark'
      return data.phone==='light'?'light':'dark'
    }
    delete data.phone
    return theme
  }
  function apply(){
    const shown=choose(),phone='phone' in document.documentElement.dataset
    document.documentElement.dataset.theme=shown
    document.querySelector('meta[name=theme-color]').content=phone?(shown==='light'?'#ffffff':'#000000'):bars[shown]
    const other=shown==='light'?'dark':'light'
    const label=other==='light'?'Usar tema claro':'Usar tema escuro'
    for(const button of buttons()){
      button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[other]+'</svg>'
      button.title=label
      button.setAttribute('aria-label',label)
    }
  }
  apply()
  handheld?.addEventListener('change',()=>{
    apply()
    document.dispatchEvent(new Event('phonechange'))
  })
  document.addEventListener('phonelight',e=>{
    try{localStorage.setItem(lightKey,JSON.stringify(e.detail))}catch{}
    apply()
  })
  document.addEventListener('DOMContentLoaded',()=>{
    apply()
    for(const button of buttons())button.onclick=()=>{
      // Com o mouse, o foco sai para o Espaço voltar a passar a cifra.
      if(!button.matches(':focus-visible'))button.blur()
      theme=theme==='light'?'dark':'light'
      try{localStorage.setItem(key,JSON.stringify(theme))}catch{}
      apply()
    }
  })
})()
