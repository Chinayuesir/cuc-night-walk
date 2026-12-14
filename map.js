import {point} from './controls.js'
// All map geometry shares the same metre coordinate system as the camera.
export function atlas(data,mini,map){
 const S=3,pad=26,[l,b,r,t]=data.bounds,W=r-l+pad*2,H=t-b+pad*2
 const mx=x=>x-l+pad,my=y=>t-y+pad
 const paper=document.createElement('canvas');paper.width=W*S;paper.height=H*S
 const c=paper.getContext('2d');c.scale(S,S)
 function ring(points){
   if(!points?.length)return
   c.moveTo(mx(points[0][0]),my(points[0][1]))
   for(let j=1;j<points.length;j++)c.lineTo(mx(points[j][0]),my(points[j][1]))
 }
 function polygon(rings,fill,line,width=.65){
   c.beginPath()
   for(const points of rings){ring(points);c.closePath()}
   if(fill){c.fillStyle=fill;c.fill('evenodd')}
   if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke()}
 }
 polygon([data.boundary],'#203435','#7b958f',1.4)
 c.save();c.clip()
 for(const a of data.areas)if(['park','forest'].includes(a.type))polygon([a.points,...a.holes],'#335047')
 for(const [type,polys] of Object.entries(data.surfaces))for(const parts of polys)polygon(parts,type==='road'?'#516167':'#414f53')
 for(const road of data.roads){
   c.beginPath();ring(road.points);c.lineWidth=road.type==='footway'?1.9:4.5;c.strokeStyle='#586868';c.stroke()
 }
 for(const a of data.areas){
   if(['park','forest'].includes(a.type))continue
   const col=({water:'#1f5770',pitch:'#356351',track:'#925c51',bleachers:'#916f58'})[a.type]||'#78765d'
   polygon([a.points,...a.holes],col,a.type==='water'?'#5194ad':'#99957e')
 }
 for(const p of data.buildings){
    const main=[772369994,198238561,523569201,768059205].includes(+p.id)
    polygon([p.points,...p.holes],main?'#ac8465':'#687785',main?'#f2cd98':'#8998a4')
 }
 c.restore()
 let projection,stamp=-100,sceneInfo=''
 function arrow(ctx,x,y,theta,m){
   ctx.save();ctx.translate(x,y);ctx.rotate(theta);ctx.scale(m,m)
   const g=ctx.createRadialGradient(0,0,3,0,0,30);g.addColorStop(0,'#f5c38892');g.addColorStop(1,'#f5c38800')
   ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,30,-2.24,-.9);ctx.fill()
   ctx.fillStyle='#ffda98';ctx.strokeStyle='#161f29';ctx.lineWidth=1.4
   ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6.6,6.4);ctx.lineTo(0,3.8);ctx.lineTo(-6.6,6.4);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()
 }
 function trace(ctx,proj,p,path,width=2.5){
   if(!path.length)return
   ctx.beginPath();ctx.moveTo(...proj(p.x,p.y))
   for(const a of path)ctx.lineTo(...proj(a.x,a.y))
   ctx.lineJoin='round';ctx.strokeStyle='#0f1c26';ctx.lineWidth=width+2;ctx.stroke()
   ctx.strokeStyle='#ffcd86';ctx.lineWidth=width;ctx.stroke()
 }
 function radar(p,route,clock){
   let key=[p.x.toFixed(2),p.y.toFixed(2),p.yaw.toFixed(2),route.length].join()
   if(key===sceneInfo||clock-stamp<44)return
   stamp=clock;sceneInfo=key
   const ctx=mini.getContext('2d'),w=mini.width
   ctx.setTransform(w/128,0,0,w/128,0,0);ctx.fillStyle='#10202c';ctx.fillRect(0,0,128,128)
   const scale=1.16
   ctx.drawImage(paper,64-mx(p.x)*scale,64-my(p.y)*scale,W*scale,H*scale)
   trace(ctx,(x,y)=>[64+(x-p.x)*scale,64-(y-p.y)*scale],p,route,2)
   ctx.strokeStyle='#fffffb35';ctx.lineWidth=.8
   for(let i=0;i<32;i++){
     let a=i/16*Math.PI,s=Math.sin(a),d=Math.cos(a),m=i%8===0?56:60
     ctx.beginPath();ctx.moveTo(64+62*s,64+62*d);ctx.lineTo(64+m*s,64+m*d);ctx.stroke()
   }
   arrow(ctx,64,64,p.yaw,1.1)
 }
 function draw(p,selected,route=[]){
   const w=map.clientWidth,h=map.clientHeight
   if(!w||!h)return
   const density=Math.max(1.5,Math.min(2.5,devicePixelRatio))
   map.width=w*density;map.height=h*density
   const ctx=map.getContext('2d');ctx.scale(density,density)
   const scale=Math.min(w/W,h/H)*.96,dx=(w-W*scale)*.5,dy=(h-H*scale)*.5
   const project=(x,y)=>[dx+mx(x)*scale,dy+my(y)*scale]
   projection={scale,dx,dy,project}
   ctx.strokeStyle='#93b2c511';ctx.lineWidth=1
   ctx.beginPath()
   for(let x=0;x<w;x+=34){ctx.moveTo(x,0);ctx.lineTo(x,h)}
   for(let y=0;y<h;y+=34){ctx.moveTo(0,y);ctx.lineTo(w,y)}ctx.stroke()
   ctx.drawImage(paper,dx,dy,W*scale,H*scale)
   ctx.font='11px Menlo, monospace';ctx.textAlign='left';ctx.fillStyle='#a3bac6'
   ctx.fillText('100 m',17,h-19);ctx.fillRect(17,h-14,100*scale,1)
   trace(ctx,project,p,route)
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
   const dense=scale<.64
   const labels=[[0,'南广场',4,20],[2,'立德楼',-12,18],[3,'明德楼',0,-19],[4,'体育场',0,-19],[5,'白杨大道',0,18],[6,'中传林',-7,scale<.82?21:-20],[7,'图书馆',28,-48],[10,'钢琴湖',-32,2]]
   for(let [i,tag,X,Y] of labels){
     if(!data.spots[i]||scale<.38&&[2,5,6].includes(i))continue
     let a=data.spots[i],[x,y]=project(...a.xy)
     ctx.fillStyle='#edf0e9';ctx.strokeStyle='#0d1824';ctx.lineWidth=3.5;ctx.font=(dense?'11':'13')+'px -apple-system,"PingFang SC",sans-serif'
     let fx=x+X,fy=y+Y*(dense?.89:1)
     ctx.strokeText(tag,fx,fy);ctx.fillText(tag,fx,fy)
   }
   for(let a of data.spots){
     let [x,y]=project(...a.xy)
     ctx.fillStyle='#eab878';ctx.strokeStyle='#111f27';ctx.lineWidth=1.65
     ctx.beginPath();ctx.arc(x,y,dense?3.6:5,0,2*Math.PI);ctx.fill();ctx.stroke()
   }
   if(selected){
     let [x,y]=project(selected.x,selected.y)
     ctx.strokeStyle='#ffddae';ctx.lineWidth=1.7;ctx.fillStyle='#ebb57655'
     ctx.beginPath();ctx.arc(x,y,10,0,2*Math.PI);ctx.fill();ctx.stroke()
   }
   arrow(ctx,...project(p.x,p.y),p.yaw,dense?.86:1.19)
 }
 function target(e){
   const [u,v]=point(map,e),x=u*map.clientWidth,y=v*map.clientHeight
   const {scale,dx,dy}=projection
   let X=(x-dx)/scale+l-pad,Y=t+pad-(y-dy)/scale
   let d=10/scale,spot
   for(let a of data.spots){
     let delta=Math.hypot(a.xy[0]-X,a.xy[1]-Y)
     if(delta<d){d=delta;spot=a}
   }
   return {x:X,y:Y,spot}
 }
 return {draw,radar,target}
}
