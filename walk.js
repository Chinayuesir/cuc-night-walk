export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const cap=(x,l,h)=>Math.min(h,Math.max(l,x))
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export const lengthOf=(a,path)=>path.reduce((m,q,i)=>m+dist(i?path[i-1]:a,q),0)
export function walker(grid,plan,notice){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const actor={x:0,y:0,z:0,ground:0,yaw:0,pitch:0,fov:54,speed:0,surface:1}
 const keys=new Set(),stick={x:0,y:0}
 let stridePhase=0,path=[],target=null,token=0,look=0,duck=0,time=0,distance=0,arrival=0,freeze=0,previousNotice=-20,aimYaw,aimPitch,active=null
 function center(spot){
   let node=grid.nearby(...spot.xy,3)
   if(!node)throw Error(spot.name+' 不可到达')
   return {...node,spot}
 }
 const anchors=plan.spots.map(center)
 function sight(a){
   const [x,y,z]=a.spot.target
   return [Math.atan2(x-a.x,y-a.y),Math.atan2(z-a.z-1.65,Math.hypot(x-a.x,y-a.y))]
 }
 function clear(){keys.clear();stick.x=stick.y=0}
 function stop(){path=[];target=null;token++;arrival=0;look=0;active=null}
 function warp(goal){
   const at=typeof goal==='number'?anchors[goal]:goal
   clear();stop();freeze=0
   const [yaw,pitch]=at.spot?sight(at):[actor.yaw,.016]
   Object.assign(actor,{x:at.x,y:at.y,ground:at.z,z:at.z+1.65,yaw,pitch,fov:54,speed:0,surface:at.surface||1})
   duck=0;stridePhase=0;aimYaw=yaw;aimPitch=pitch
 }
 function face(dx,dy){
   actor.yaw=wrap(actor.yaw+dx);actor.pitch=cap(actor.pitch+dy,-1.31,1.35)
   look=2.15;arrival=0
 }
 function find(a){return anchors.findIndex(x=>x.spot===a)}
 function nearest(){
   let d=Infinity,n=0
   for(let i=0;i<anchors.length;i++){
      const x=dist(actor,anchors[i])
      if(x<d){d=x;n=i}
   }
   return [n,d]
 }
 function run(route,dest){
    stop();clear();path=route.slice();target=dest;freeze=0
    if(!path.length){notice('这里没有连通的步道，请换个位置');target=null;return}
    active={...actor}
 }
 async function go(dest){
    stop();let gen=token
    const route=await grid.plan(actor,dest)
    if(token===gen)run(route,dest)
 }
 function reached(){
   if(target?.spot){
      ;[aimYaw,aimPitch]=sight(target);arrival=1.95
      notice('抵达 '+target.spot.name)
   }
   target=null;active=null;actor.speed=0
 }
 function tick(dt){
    dt=Math.min(.075,Math.max(dt,0))
    look=Math.max(0,look-dt);time+=dt
    const pressed=(a,b)=>keys.has(a)||keys.has(b)?1:0
    let front=pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown')+stick.y
    let right=pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')+stick.x
    const rotate=Number(keys.has('KeyE'))-Number(keys.has('KeyQ'))
    if(rotate)face(dt*1.54*rotate,0)
    const mag=Math.hypot(front,right),fast=pressed('ShiftLeft','ShiftRight')
    const oldX=actor.x,oldY=actor.y
    if(mag>.0001){
       stop()
       // Retain low-speed precision near the centre. Keyboard speeds stay unchanged.
       const analog=stick.x!==0||stick.y!==0
       const rate=analog?5.6*(.56+.44*Math.min(1,mag)):fast?4.9:2.38
       const k=Math.min(1,mag)/mag*dt*rate
       const ca=Math.cos(actor.yaw),sa=Math.sin(actor.yaw)
       grid.move(actor,(sa*front+ca*right)*k,(ca*front-sa*right)*k)
    }else if(path.length){
       let to=path[0],d=dist(actor,to)
       const k=Math.min(d,(fast?5.4:3.24)*dt),a=Math.atan2(to.x-actor.x,to.y-actor.y)
       if(!look){
         const focus=d<2.8&&path[1]?Math.atan2(path[1].x-to.x,path[1].y-to.y):a
         const yaw=a+wrap(focus-a)*cap(1-d/2.8,0,.86)
         actor.yaw=wrap(actor.yaw+cap(wrap(yaw-actor.yaw)*(1-Math.exp(-dt*5)),-2.48*dt,2.48*dt))
         actor.pitch+=(.025-actor.pitch)*(1-Math.exp(-dt*3))
       }
       if(d>.0001)grid.move(actor,Math.sin(a)*k,Math.cos(a)*k)
       if(dist(actor,to)<.0006){
         path.shift();if(!path.length)reached()
       }
    }else if(arrival>0){
       const f=1-Math.exp(-dt*3.7)
       actor.yaw=wrap(actor.yaw+wrap(aimYaw-actor.yaw)*f)
       actor.pitch+=(aimPitch-actor.pitch)*f;arrival-=dt
    }
    const advance=Math.hypot(actor.x-oldX,actor.y-oldY)
    if(advance<.00001&&(mag>.1||path.length)){
       freeze+=dt
       if(freeze>.32){
          if(path.length)stop()
          if(time-previousNotice>4){notice('前方无法通行，换个方向试试');previousNotice=time}
          freeze=0
       }
    }else freeze=0
    distance+=advance
    actor.speed=dt>0?advance/dt:0
    duck+=(Math.min(actor.speed/2,1)-duck)*(1-Math.exp(-dt*10))
    const step=.478+.161*actor.speed+.113*Math.max(0,actor.speed-1.7)
    stridePhase+=Math.PI*2*advance/step
    const bob=reduced?0:.016*Math.sin(stridePhase)*duck
    actor.z+=(actor.ground+1.65+bob-actor.z)*(1-Math.exp(-dt*16))
    return actor
 }
 warp(0)
 return {actor,clear,stop,tick,run,go,warp,anchors,nearest,find,face,keys,stick,get path(){return path},get target(){return target},get distance(){return distance}}
}
