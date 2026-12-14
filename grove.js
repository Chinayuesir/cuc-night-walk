import * as T from './lib/three.module.js'
// Tree bases in metres, projected to a separate shadow and garden light atlas.
// R contact and canopy, G illumination, B embedded lamps, A exposed root soil.
export function grove(data){
 const w=3072,s=w/768,pix=new Uint8Array(w*w*4)
 const trees=data.meshes.flatMap(m=>m.inst||[]).map(a=>[a[12],a[13]])
 const lamps=[]
 function paint(x,y,radius,lamp){
   const X=(x+160)*s,Y=(y+126)*s,r=Math.ceil(s*radius)
   for(let j=Math.max(0,Math.floor(Y-r));j<Math.min(w,Y+r);j++)for(let i=Math.max(0,Math.floor(X-r));i<Math.min(w,X+r);i++){
      const dx=(i+.5-X)/s,dy=(j+.5-Y)/s,d=dx*dx+dy*dy
      const k=(i+j*w)*4
      if(lamp){
        pix[k+1]=Math.min(255,pix[k+1]+Math.round(149*Math.exp(-d*.16)+100*Math.exp(-d*1.8)))
        if(d<.6)pix[k+2]=Math.round(255*Math.exp(-d*5))
      }else{
        const wide=dx*dx*.52+dy*dy*.38
        pix[k]=Math.max(pix[k],Math.round(82*Math.exp(-wide*.43)+153*Math.exp(-d*2.7)))
        if(d<4)pix[k+3]=Math.max(pix[k+3],Math.round(255*Math.exp(-d*1.8)))
      }
   }
 }
 for(const [x,y] of trees){
    paint(x,y,6.5,false)
    const forest=x>-34&&x<84&&y>326&&y<366
    const avenue=x>-75&&x<256&&Math.abs(Math.abs(y-299)-6.8)<.73
    if(avenue&&Math.floor((x+2)/8.4)%2===0)lamps.push([x+.13,y+(y<299?.93:-.93)])
    if(forest&&Math.sin(x*22.43+y*178.22)>.54&&!lamps.some(([a,b])=>(a-x)**2+(b-y)**2<65))lamps.push([x-.48,y-.53])
 }
 for(const [x,y] of lamps)paint(x,y,6.4,true)
 const atlas=new T.DataTexture(pix,w,w,T.RGBAFormat)
 atlas.minFilter=T.LinearMipmapLinearFilter;atlas.magFilter=T.LinearFilter
 atlas.generateMipmaps=true;atlas.needsUpdate=true
 return atlas
}
