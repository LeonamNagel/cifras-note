// O Chrome só lê arquivos dentro da pasta da extensão. Copie para lá os
// módulos que ela divide com o app. Rode depois de mudar um deles.
import {copyFile,mkdir} from 'node:fs/promises'

export const shared=['match.js','idioma.js','palpite.js','parser.js']
export const from=name=>new URL('../app/'+name,import.meta.url)
export const to=name=>new URL('../extensao/nucleo/'+name,import.meta.url)

if(import.meta.main){
  await mkdir(to(''),{recursive:true})
  for(const name of shared)await copyFile(from(name),to(name))
  console.log('Copiados:',shared.join(', '))
}
