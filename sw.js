// Na nuvem, publicar.mjs põe aqui a marca do conteúdo. Cada versão do app é
// guardada inteira e aberta sem esperar a rede. Vazia, confira sempre o servidor.
const version=''
const shell='cifras-shell-'+(version || 'v6')
const resources=['./','index.html','manifest.webmanifest','imagens/icon-192.png','imagens/icon-512.png','imagens/praia.svg',
  'app/style.css','app/library.css','app/inicio.css','app/inicio.js','app/guitar.css','app/guia.css','app/distancia.css','app/celular.css','app/celular.js','app/escuta.js','app/idioma.js','app/piano.css','app/piano.js','app/ouvir.css','app/batidas.css','app/batidas.js','app/batida.js','app/ouvir.js','app/videos.js','app/karaokes.js','app/melodia.js','app/theme.js','app/app.js','app/catalog.js','app/alternatives.js','app/parser.js','app/songs.js',
  'app/repertorio.js','app/luau-catalogo.js','app/layout.js','app/library.js','app/luau.js','app/estilos.js','app/voice.js','app/follower.js','app/match.js','app/quality.js','app/harmony.js','app/formas.js','app/guitar.js','app/gravador.js','app/palpite.js','app/afinador.js','app/afinacao.js','app/afinador.css','app/aquecimento.js','app/exercicios.js','app/aquecimento.css','app/historico.js','app/tocadas.js','app/historico.css','app/rehearsal.js','app/storage.js','app/nuvem.js','app/versao.js',
  // Amostras do piano, para o pianinho soar também sem internet.
  'app/piano/A1.mp3','app/piano/C2.mp3','app/piano/Ds2.mp3','app/piano/Fs2.mp3','app/piano/A2.mp3','app/piano/C3.mp3','app/piano/Ds3.mp3','app/piano/Fs3.mp3','app/piano/A3.mp3','app/piano/C4.mp3','app/piano/Ds4.mp3','app/piano/Fs4.mp3','app/piano/A4.mp3','app/piano/C5.mp3','app/piano/Ds5.mp3','app/piano/Fs5.mp3','app/piano/A5.mp3','app/piano/C6.mp3','app/piano/Ds6.mp3','app/piano/Fs6.mp3','app/piano/A6.mp3','app/piano/C7.mp3']
  // O Cloudflare desvia index.html para a raiz, e desvio guardado não abre.
  .filter(file=>!version || file!=='index.html')
const paths=new Set(resources.map(file=>new URL(file,self.registration.scope).href))
self.addEventListener('install',event=>{
  self.skipWaiting()
  event.waitUntil(caches.open(shell).then(c=>c.addAll(resources.map(file=>new Request(file,{cache:'reload'})))))
})
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('cifras-shell-')&&key!==shell || version&&key==='cifras-txt-v1')await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET')return
  // O link de uma música abre a mesma página: o que vem depois de ? fica com o app.
  const root=self.registration.scope
  const key=req.mode==='navigate' && req.url.startsWith(root+'?')?root:req
  const asset=key===root || paths.has(req.url.split('#')[0])
  const txt=req.url.startsWith(self.registration.scope+'cifras/')&&req.url.endsWith('.txt')
  const tune=['melodias/','batidas/'].some(f=>req.url.startsWith(self.registration.scope+f))&&req.url.endsWith('.json')
  const pack=req.url.startsWith(self.registration.scope+'cifras/pacote-')
  if(pack)return event.respondWith((async()=>{
    const cache=await caches.open('cifras-pacote-v1')
    const hit=await cache.match(req)
    if(hit)return hit
    try{
      const response=await fetch(req)
      if(response.ok)await cache.put(req,response.clone()).catch(()=>{})
      return response
    }catch{
      // Sem rede logo após uma atualização, vale o pacote anterior.
      const [old]=await cache.keys()
      return old?await cache.match(old):Response.error()
    }
  })())
  if(!asset&&!txt&&!tune)return
  event.respondWith((async()=>{
    const cache=await caches.open(asset?shell:tune?'cifras-melodias-v1':'cifras-txt-v1')
    if(navigator.onLine===false || version&&!tune){
      const hit=await cache.match(key)
      if(hit)return hit
    }
    try{
      // Confira sempre com o servidor: módulos antigos e novos não combinam.
      const response=await fetch(req,{cache:'no-cache',signal:AbortSignal.timeout?.(4000)})
      // O login da nuvem venceu: deixe o navegador ir para a tela de entrada.
      if(response.type==='opaqueredirect')return response
      if(response.ok){
        if(asset||tune||version)await cache.put(key,response.clone()).catch(()=>{})
        return response
      }
      return await cache.match(key) || response
    }catch{return await cache.match(key) || Response.error()}
  })())
})
