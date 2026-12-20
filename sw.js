const shell='cifras-shell-v4'
const resources=['./','index.html','manifest.webmanifest','imagens/icon-192.png','imagens/icon-512.png','imagens/praia.svg',
  'app/style.css','app/library.css','app/guitar.css','app/guia.css','app/distancia.css','app/piano.css','app/piano.js','app/melodia.js','app/theme.js','app/app.js','app/catalog.js','app/alternatives.js','app/parser.js','app/songs.js',
  'app/repertorio.js','app/luau-catalogo.js','app/layout.js','app/library.js','app/luau.js','app/voice.js','app/follower.js','app/match.js','app/quality.js','app/harmony.js','app/guitar.js','app/gravador.js','app/palpite.js','app/afinador.js','app/afinacao.js','app/afinador.css','app/historico.js','app/tocadas.js','app/historico.css','app/rehearsal.js','app/storage.js']
const paths=new Set(resources.map(file=>new URL(file,self.registration.scope).href))
self.addEventListener('install',event=>{
  self.skipWaiting()
  event.waitUntil(caches.open(shell).then(c=>c.addAll(resources.map(file=>new Request(file,{cache:'reload'})))))
})
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('cifras-shell-')&&key!==shell)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET')return
  const asset=paths.has(req.url.split('#')[0])
  const txt=req.url.startsWith(self.registration.scope+'cifras/')&&req.url.endsWith('.txt')
  const tune=req.url.startsWith(self.registration.scope+'melodias/')&&req.url.endsWith('.json')
  if(!asset&&!txt&&!tune)return
  event.respondWith((async()=>{
    const cache=await caches.open(asset?shell:tune?'cifras-melodias-v1':'cifras-txt-v1')
    if(navigator.onLine===false){
      const hit=await cache.match(req)
      if(hit)return hit
    }
    try{
      // Confira sempre com o servidor: módulos antigos e novos não combinam.
      const response=await fetch(req,{cache:'no-cache',signal:AbortSignal.timeout?.(4000)})
      if(response.ok){
        if(asset||tune)await cache.put(req,response.clone()).catch(()=>{})
        return response
      }
      return await cache.match(req) || response
    }catch{return await cache.match(req) || Response.error()}
  })())
})
