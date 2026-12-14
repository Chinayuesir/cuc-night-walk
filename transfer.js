import {ranges} from './ranges.js'
const total=Object.values(ranges).reduce((sum,a)=>sum+a.bytes,0)
const received=new Map()
export function updateLoad(url,n){
 received.set(url,n)
 const ratio=Array.from(received.values()).reduce((sum,len)=>sum+len,0)/total
 document.querySelector('#meter i').style.width=(94*ratio)+'%'
 document.getElementById('wait').textContent=ratio<1?'载入模型与步道　'+Math.floor(100*ratio)+'%':'正在准备光影与声音'
}
async function read(url,size,target,offset,step){
 for(let attempt=0;attempt<=2;attempt++){
    const controller=new AbortController()
    let timer
    const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),45000)}
    try{
      reset()
      const r=await fetch(url,{cache:attempt?'reload':'default',signal:controller.signal})
      if(!r.ok)throw Error(url+' '+r.status)
      let cursor=0
      const put=bytes=>{
        if(cursor+bytes.length>size)throw Error('分段长度有误 '+url)
        target.set(bytes,offset+cursor);cursor+=bytes.length
        step(url,cursor);reset()
      }
      if(r.body&&r.body.getReader){
        const reader=r.body.getReader()
        while(true){
          const {value,done}=await reader.read()
          if(done)break
          put(value)
        }
      }else put(new Uint8Array(await r.arrayBuffer()))
      if(cursor!==size)throw Error('分段不完整 '+url)
      return
    }catch(e){
      controller.abort()
      if(attempt===2)throw e
      await new Promise(ok=>setTimeout(ok,450*(1+attempt)))
    }finally{clearTimeout(timer)}
 }
}
export async function readParts(key,step){
 const entry=ranges[key]
 const target=new Uint8Array(entry.bytes)
 let p=0,i=0
 async function next(){
   while(i<entry.parts.length){
     const [url,size]=entry.parts[i++]
     const offset=p;p+=size
     await read(url,size,target,offset,step)
   }
 }
 await Promise.all([next(),next()])
 if(p!==target.length)throw Error('资源目录有误')
 return target.buffer
}
