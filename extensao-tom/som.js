// Muda o tom ao vivo com o Rubber Band, sem mudar a velocidade.
const REALTIME=0x1,FINER=0x20000000,TIMBRE=0x01000000,CONSISTENTE=0x04000000,JUNTOS=0x10000000
const CANAIS=2,BLOCO=128,FILA=32768
class Tom extends AudioWorkletProcessor{
  constructor({processorOptions}){
    super()
    const nada=()=>0,wasi=new Proxy({},{get:()=>nada})
    this.w=new WebAssembly.Instance(processorOptions.modulo,{wasi_snapshot_preview1:wasi,env:wasi}).exports
    this.w._initialize()
    this.rb=this.w.rb_new(sampleRate,CANAIS,REALTIME|FINER|TIMBRE|CONSISTENTE|JUNTOS,1,1)
    this.w.rb_set_max_process_size(this.rb,BLOCO)
    this.lugar=4096
    this.dados=[0,1].map(()=>this.w.wasm_malloc(this.lugar*4))
    this.lista=this.w.wasm_malloc(8)
    new Uint32Array(this.w.memory.buffer,this.lista,2).set(this.dados)
    this.fila=[0,1].map(()=>new Float32Array(FILA))
    this.semitons=0
    this.zera()
    this.port.onmessage=({data})=>{
      if(data==='zera')return this.zera()
      const antes=this.semitons
      this.semitons=data
      this.w.rb_set_pitch_scale(this.rb,2**(data/12))
      if(!antes)this.zera()
    }
  }
  zera(){this.w.rb_reset(this.rb);this.le=0;this.escreve=0;this.pronto=false}
  process([entra],[sai]){
    if(!entra.length)return true
    const par=i=>entra[i]||entra[0]
    if(!this.semitons){for(let c=0;c<sai.length;c++)sai[c].set(par(c));return true}
    const {w,rb}=this
    for(let c=0;c<CANAIS;c++)new Float32Array(w.memory.buffer,this.dados[c],BLOCO).set(par(c))
    w.rb_process(rb,this.lista,BLOCO,0)
    let n
    while((n=Math.min(w.rb_available(rb),this.lugar))>0){
      w.rb_retrieve(rb,this.lista,n)
      for(let c=0;c<CANAIS;c++){
        const veio=new Float32Array(w.memory.buffer,this.dados[c],n),fila=this.fila[c]
        for(let i=0;i<n;i++)fila[(this.escreve+i)%FILA]=veio[i]
      }
      this.escreve+=n
    }
    // Uma folga evita buracos: o Rubber Band entrega o som em pedaços.
    if(!this.pronto&&this.escreve-this.le>=1024)this.pronto=true
    if(this.pronto){
      if(this.escreve-this.le<BLOCO){this.pronto=false;this.falhas=(this.falhas||0)+1;this.port.postMessage({falhas:this.falhas});return true}
      for(let c=0;c<sai.length;c++)for(let i=0;i<BLOCO;i++)sai[c][i]=this.fila[c][(this.le+i)%FILA]
      this.le+=BLOCO
    }
    return true
  }
}
registerProcessor('tom',Tom)
