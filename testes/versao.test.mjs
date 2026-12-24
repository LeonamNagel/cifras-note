import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decide} from '../app/versao.js'

test('a versão nova entra sozinha na abertura e não interrompe quem está usando',()=>{
  const base={ready:true,touched:false,hidden:false,busy:false,recent:false}
  assert.equal(decide({...base,ready:false}),'nada')
  assert.equal(decide(base),'trocar')
  assert.equal(decide({...base,touched:true}),'avisar')
  assert.equal(decide({...base,touched:true,hidden:true}),'trocar')
  assert.equal(decide({...base,touched:true,hidden:true,busy:true}),'avisar')
  assert.equal(decide({...base,recent:true}),'avisar')
})
