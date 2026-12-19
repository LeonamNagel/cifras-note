const shell='cifras-shell-v2'
const resources=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','praia.svg',
  'style.css','library.css','guitar.css','guia.css','distancia.css','theme.js','app.js','catalog.js','alternatives.js','parser.js','songs.js',
  'repertorio.js','luau-catalogo.js','layout.js','library.js','luau.js','voice.js','follower.js','match.js','quality.js','harmony.js','guitar.js','gravador.js','palpite.js','afinador.js','afinacao.js','afinador.css','historico.js','tocadas.js','historico.css','rehearsal.js','storage.js']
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
  if(!asset&&!txt)return
  event.respondWith((async()=>{
    const cache=await caches.open(asset?shell:'cifras-txt-v1')
    if(navigator.onLine===false){
      const hit=await cache.match(req)
      if(hit)return hit
    }
    try{
      // Confira sempre com o servidor: módulos antigos e novos não combinam.
      const response=await fetch(req,{cache:'no-cache',signal:AbortSignal.timeout?.(4000)})
      if(response.ok){
        if(asset)await cache.put(req,response.clone()).catch(()=>{})
        return response
      }
      return await cache.match(req) || response
    }catch{return await cache.match(req) || Response.error()}
  })())
})
