// A walkable sample stores millimetres above the Blender datum. XY is metric and north is +Y.
export function terrain(buffer){
 const [ox,oy,res,w,h]=new Float32Array(buffer,0,5),n=w*h
 if(!(w>0&&h>0&&res>0&&n*2+20<=buffer.byteLength))throw Error('地面数据不完整')
 const heights=new Int16Array(buffer,20,n),kind=buffer.byteLength>=20+n*3?new Uint8Array(buffer,20+2*n,n):new Uint8Array(n)
 const id=(x,y)=>{let i=Math.floor((x-ox)/res+.50000001),j=Math.floor((y-oy)/res+.50000001);return i<0||j<0||i>=w||j>=h?-1:i+j*w}
 const cell=k=>({x:ox+(k%w)*res,y:oy+Math.floor(k/w)*res,z:heights[k]*.001,surface:kind[k]})
 const valid=k=>k>=0&&k<n&&heights[k]!==-32768
 function at(x,y){let i=id(x,y);return valid(i)?heights[i]*.001:null}
 function nearby(x,y,range=4){
   let i=id(x,y)
   if(valid(i))return {x,y,z:heights[i]*.001,surface:kind[i]}
   let best=null,d2=range*range,limit=Math.ceil(range/res)
   let cx=Math.floor((x-ox)/res+.50000001),cy=Math.floor((y-oy)/res+.50000001)
   for(let r=1;r<=limit&&r*res<Math.sqrt(d2)*1.51+.3;r++){
     for(let j=-r;j<=r;j++)for(let a=-r;a<=r;a+=Math.abs(j)===r?1:2*r){
       let X=cx+a,Y=cy+j,k=X+Y*w
       if(X<0||Y<0||X>=w||Y>=h||!valid(k))continue
       let dx=ox+X*res-x,dy=oy+Y*res-y
       if(dx*dx+dy*dy<d2){best=k;d2=dx*dx+dy*dy}
     }
   }
   return best===null?null:cell(best)
 }
 function edge(a,b){
   if(!valid(b)||!valid(a)||Math.abs(heights[b]-heights[a])>255)return false
   let dx=b%w-a%w
   if(dx&&Math.abs(b-a)>1){
     let h1=heights[a+dx],h2=heights[b-dx]
     if(Math.abs(h1-heights[a])>255||Math.abs(h2-heights[a])>255||Math.abs(h1-heights[b])>255||Math.abs(h2-heights[b])>255)return false
   }
   return true
 }
 function move(p,dx,dy,slide=true){
   const pieces=Math.max(1,Math.ceil(Math.hypot(dx,dy)/(.42*res)))
   dx/=pieces;dy/=pieces
   let i=id(p.x,p.y),hit=false
   for(let k=0;k<pieces;k++){
     let x=p.x+dx,y=p.y+dy
     if(!edge(i,id(x,y))){
        if(!slide)return false
        hit=true
        if(edge(i,id(x,p.y)))y=p.y
        else if(edge(i,id(p.x,y)))x=p.x
        else break
     }
     p.x=x;p.y=y;i=id(x,y)
   }
   p.ground=heights[i]*.001;p.surface=kind[i]
   return !hit
 }
 // Intersect grid boundaries in travel order. move() splits each step at
 // 0.42 cells, so two boundary crossings that can share one step must
 // also have both cardinal neighbours open.
 function line(a,b){
   let cur=id(a.x,a.y),end=id(b.x,b.y)
   if(!valid(cur)||!valid(end))return false
   let dx=(b.x-a.x)/res,dy=(b.y-a.y)/res
   let sx=Math.sign(dx),sy=Math.sign(dy),cx=cur%w,cy=Math.floor(cur/w)
   let tx=dx?(cx+.5*sx-(a.x-ox)/res)/dx:Infinity
   let ty=dy?(cy+.5*sy-(a.y-oy)/res)/dy:Infinity
   const pad=.421/Math.hypot(dx,dy);let k=w+h
   while(cur!==end&&k-->0){
      const step=Math.abs(tx-ty)<1e-8?sx+sy*w:tx<ty?sx:sy*w
      if(Math.abs(tx-ty)<=pad&&Math.max(tx,ty)<=1+1e-8&&!edge(cur,cur+sx+sy*w))return false
      if(!edge(cur,cur+step))return false
      if(Math.abs(step)!==w)tx+=Math.abs(1/dx)
      if(Math.abs(step)!==1)ty+=Math.abs(1/dy)
      cur+=step
   }
   return cur===end
 }
 // Hierarchical, road-weighted A*. A denser second pass covers narrow stairs and ramps.
 function search(from,to){
   const start=id(from.x,from.y),end=id(to.x,to.y)
   if(!valid(start)||!valid(end))return []
   if(line(from,to)&&Math.hypot(from.x-to.x,from.y-to.y)<38)return [to]
   const gx=end%w,gy=Math.floor(end/w),sx=start%w,sy=Math.floor(start/w)
   function solve(step,budget){
    const cols=Math.ceil(w/step),rows=Math.ceil(h/step),count=cols*rows
    const u0=sx%step,v0=sy%step
    const base=Math.floor(sx/step)+Math.floor(sy/step)*cols
    const g=new Float32Array(count).fill(Infinity),parent=new Int32Array(count).fill(-1),done=new Uint8Array(count)
    const heap=[],F=[]
    function push(k,f){
      let i=heap.length
      while(i>0){let j=(i-1)>>1;if(F[j]<=f)break;heap[i]=heap[j];F[i]=F[j];i=j}
      heap[i]=k;F[i]=f
    }
    function pop(){
      let first=heap[0],last=heap.pop(),score=F.pop()
      if(heap.length){
       let i=0,j
       while((j=2*i+1)<heap.length){
         if(j+1<heap.length&&F[j+1]<F[j])j++
         if(F[j]>=score)break
         heap[i]=heap[j];F[i]=F[j];i=j
       }
       heap[i]=last;F[i]=score
      }
      return first
    }
    function node(k){return u0+(k%cols)*step+(v0+Math.floor(k/cols)*step)*w}
    g[base]=0;push(base,0)
    while(heap.length&&budget-->0){
      let k=pop()
      if(done[k])continue
      done[k]=1
      let a=node(k),x=a%w,y=Math.floor(a/w)
      if(Math.abs(x-gx)<=step*2&&Math.abs(y-gy)<=step*2&&line(cell(a),to)){
        let path=[to]
        for(let m=k;m!==base;m=parent[m])path.push(cell(node(m)))
        path.push(from);path.reverse()
        const smoothed=[]
        for(let i=0;i<path.length-1;){
           let j=Math.min(path.length-1,i+Math.ceil(19/step/res))
           while(j>i&&!line(path[i],path[j]))j--
           if(i===j)return null
           smoothed.push(path[j]);i=j
        }
        return smoothed
      }
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        let X=x+dx*step,Y=y+dy*step
        if(X<u0||X>=w||Y<v0||Y>=h||(!dx&&!dy))continue
        let next=k+dx+dy*cols,inc=dx+dy*w,b=a+inc*step
        if(done[next]||!valid(b))continue
        let cost=g[k]+(dx&&dy?1.41421356:1)*step*(kind[b]===2?1.56:kind[b]===0?1.18:1)
        if(cost>=g[next])continue
        let j=a
        for(let h=0;h<step&&edge(j,j+inc);h++)j+=inc
        if(j!==b)continue
        g[next]=cost;parent[next]=k
        let xx=Math.abs(gx-X),yy=Math.abs(gy-Y)
        push(next,cost+1.16*(Math.max(xx,yy)+.41421356*Math.min(xx,yy)))
      }
    }
    return null
   }
   const straight=Math.hypot(from.x-to.x,from.y-to.y)
   const length=path=>path.reduce((v,b,i)=>{const a=i?path[i-1]:from;return v+Math.hypot(a.x-b.x,a.y-b.y)},0)
   let path=solve(5,320000)
   for(let step of [2,1]){
     if(path&&(straight>110||length(path)<1.58*straight+3))break
     const other=solve(step,step===2?500000:430000)
     if(other&&(!path||length(other)<length(path)))path=other
   }
   return path||[]
 }
 return {at,nearby,move,search,cell,id,kind,res,w,h,ox,oy,line}
}
export function navigatorFor(buffer){
 const grid=terrain(buffer)
 let pending=new Map(),token=0,worker
 try{
   const code='const makeGrid='+terrain.toString()+';let grid;onmessage=({data:d})=>{if(d.buffer){grid=makeGrid(d.buffer);return}postMessage({t:d.t,path:grid.search(d.start,d.end)})}'
   const uri=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
   worker=new Worker(uri);URL.revokeObjectURL(uri)
   worker.onmessage=({data})=>{pending.get(data.t)?.resolve(data.path);pending.delete(data.t)}
   worker.onerror=()=>{worker.terminate();worker=null;for(let x of pending.values())x.resolve(grid.search(x.start,x.end));pending.clear()}
   worker.postMessage({buffer})
 }catch{worker=null}
 function plan(a,b){
   const start={x:a.x,y:a.y},end={x:b.x,y:b.y,z:b.z}
   if(!worker)return Promise.resolve(grid.search(start,end))
   return new Promise(resolve=>{let t=++token;pending.set(t,{start,end,resolve});worker.postMessage({start,end,t})})
 }
 return Object.assign(grid,{plan})
}
