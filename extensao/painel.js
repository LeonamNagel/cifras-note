const css=`
:host{all:initial}
*{box-sizing:border-box;font:500 15px/1.4 -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif}
[hidden]{display:none!important}
/* O anúncio fixo do site ocupa a base da tela. */
#dock{position:fixed;right:24px;bottom:112px;z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;gap:10px;color:#f7f6f2}
#bar{display:flex;border-radius:24px;background:#1e1f22;border:1px solid #4b4c52;box-shadow:0 4px 18px #0008;overflow:hidden}
button{border:0;background:none;color:inherit;cursor:pointer;min-height:46px;padding:0 16px}
button:hover{background:#3a3b40}
button:focus-visible{outline:2px solid #ffc363;outline-offset:-3px}
#mic{display:flex;align-items:center;gap:9px}
#mic[aria-pressed=true]{background:#492529;color:#ffbaba}
#more{border-left:1px solid #4b4c52}
svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round}
#panel{width:310px;padding:16px;border-radius:14px;background:#1e1f22;border:1px solid #4b4c52;box-shadow:0 4px 18px #0008}
#panel p{margin:0 0 12px}
label{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}
select{background:#141518;color:inherit;border:1px solid #4b4c52;border-radius:8px;padding:7px}
#actions{display:flex;gap:8px;flex-wrap:wrap}
#actions button{min-height:38px;border-radius:9px;background:#2a2b2f}
#actions button:hover{background:#3a3b40}
#actions button.main{background:#ffc363;color:#191714}
`
export const names={'pt-BR':'português','en-US':'inglês'}

export function createPanel({toggle,language,opened}){
  const host=document.createElement('div')
  host.id='cifras-note'
  const root=host.attachShadow({mode:'open'})
  root.innerHTML=`<style>${css}</style><div id="dock">
    <section id="panel" aria-label="Opções da voz" hidden>
      <label>Idioma da música<select><option value="pt-BR">Português</option><option value="en-US">Inglês</option></select></label>
      <p role="status"></p><div id="actions"></div>
    </section>
    <div id="bar"><button id="mic" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v3m-3 0h6"/></svg><span>Voz</span></button>
    <button id="more" aria-label="Opções da voz" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.4m6.4 0h.4m6.4 0h.4"/></svg></button></div></div>`
  const $=selector=>root.querySelector(selector)
  const panel=$('#panel'),mic=$('#mic'),more=$('#more'),select=$('select')
  function open(value=true){
    panel.hidden=!value
    more.ariaExpanded=String(value)
  }
  mic.onclick=toggle
  more.onclick=()=>{
    const value=panel.hidden
    open(value)
    if(value)opened()
  }
  select.onchange=()=>language(select.value)
  // As teclas usadas no painel não devem acionar atalhos do site.
  host.addEventListener('keydown',event=>event.stopPropagation())
  return {
    show(visible){
      if(visible && !host.isConnected)document.documentElement.append(host)
      else if(!visible)host.remove()
    },
    open,
    language:value=>{select.value=value},
    state(text,active){
      mic.querySelector('span').textContent=text
      mic.ariaPressed=String(active)
      mic.ariaLabel=active?'Parar microfone · '+text:'Acompanhar por voz'
    },
    // actions: [texto, função], a primeira em destaque.
    message(text,actions=[]){
      $('[role=status]').textContent=text
      $('#actions').replaceChildren(...actions.map(([name,run],i)=>{
        const button=document.createElement('button')
        button.textContent=name
        button.className=i?'':'main'
        button.onclick=run
        return button
      }))
    }
  }
}
