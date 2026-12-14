import {bindSeek,setupScreen,axes,point,stickInput,restStick} from './controls.js'
import {readParts,updateLoad} from './transfer.js'
import {installShare} from './share.js'
import {create} from './world.js'
import {makeSound} from './sound.js'
import {navigatorFor} from './navigation.js'
import {atlas} from './map.js?v=102'
import {walker,cap,dist,lengthOf} from './walk.js?v=102'
import {Vector3} from './lib/three.module.js'
const $=q=>document.querySelector(q),el=n=>document.getElementById(n)
const canvas=el('view'),voice=el('voice'),slider=$('input'),status=el('wait'),room=el('room')
const params=new URLSearchParams(location.search),manual=params.has('inspect'),measure=params.has('benchmark')
const buttons=[['南广场',0,0],['立德楼',2,2],['明德楼',3,3],['体育场',5,4],['图书馆',6,7],['博物馆',9,9],['钢琴湖',10,11]]
const guideStops=[0,0,2,3,3,4,7,7,8,9,10,11]
const pressed=(id,v)=>el(id).setAttribute('aria-pressed',String(!!v))
let noticeTimer
function notice(msg){
 el('notice').textContent=msg;el('notice').classList.add('show')
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el('notice').classList.remove('show'),1850)
}
async function main(){
 const mobile=matchMedia('(any-pointer:coarse), (hover:none)')
 const markTouch=()=>room.classList.add('touchMode')
 if(mobile.matches||navigator.maxTouchPoints>0)markTouch()
 addEventListener('pointerdown',e=>{if(e.pointerType==='touch')markTouch()},{capture:true,passive:true})
 const canPlay=new Promise((yes,no)=>{voice.addEventListener('loadedmetadata',yes,{once:true});voice.addEventListener('error',no,{once:true})})
 const mix=fetch('media/mix.wav').then(r=>{if(!r.ok)throw Error('旁白加载失败');return r.arrayBuffer()}).then(a=>{
    voice.src=URL.createObjectURL(new Blob([a],{type:'audio/wav'}));voice.load();return canPlay
 })
 const [w,data,buffer,cue]=await Promise.all([create(canvas,updateLoad),fetch('media/plan.json').then(r=>r.json()),readParts('ground',updateLoad),fetch('media/voice.json').then(r=>r.json()),mix])
 const sound=makeSound(),grid=navigatorFor(buffer),chart=atlas(data,el('mini'),el('plan')),walk=walker(grid,data,notice),p=walk.actor
 const stats={samples:[]}
 let isWalk=true,dialog='',returnFocus=null,resume=false,choice=null,route=[],ticket=0,hidden=false
 let elapsed=0,stamp=0,last=-1,place='',playTime=0,cc=false,orbit={},prior=false,seeking=false,quiet=0
 let dragged=false,audioUnlocked=false,tips=true
 const keyCodes=new Set(['KeyW','KeyA','KeyS','KeyD','KeyE','KeyQ','ShiftLeft','ShiftRight','ArrowUp','ArrowLeft','ArrowRight','ArrowDown'])
 const nav=$('nav')
 const posLabel=()=>{let [index,range]=walk.nearest();return range<85?index:-1}
 function audio(){
   sound.on(isWalk&&!voice.muted&&!document.hidden)

 }
 function unlock(event){

   if(!isWalk||voice.muted)return

   if(audioUnlocked)return
   audioUnlocked=true;sound.unlock().then(ok=>audioUnlocked=ok)
 }
 for(const type of ['pointerdown','pointerup','keydown','click'])addEventListener(type,unlock,true)
 addEventListener('pagehide',()=>{pause();sound.on(false)})
 addEventListener('pageshow',audio)
 let native=true
 el('qualityMode').onclick=()=>{
    native=!native
    el('qualityMode').textContent=native?'切换到流畅模式':'恢复原画模式'
    size();render()
 }
 function size(){
   const x=canvas.clientWidth,y=canvas.clientHeight
   if(!x||!y)return
   const touch=room.classList.contains('touchMode')
   const budget=native?(touch?1600*2400:3840*2160):(touch?1440*850:1920*1080)
   const scale=Math.min(devicePixelRatio,Math.sqrt(budget/(x*y)),(native?4096:(touch?1710:2160))/Math.max(x,y))
   w.resize(Math.max(1,Math.round(x*scale)),Math.max(1,Math.round(y*scale)))
   if(dialog==='sheet')chart.draw(p,choice,route)
 }
 if(typeof ResizeObserver==='function'){const watcher=new ResizeObserver(size);watcher.observe(canvas);watcher.observe(el('plan'))}
 function pause(){voice.pause();icon()}
 function icon(){
   el('play').setAttribute('aria-label',voice.paused?'播放':'暂停')
   $('#play path').setAttribute('d',voice.paused?'M6 3L21 12 6 21Z':'M5 4h5v16H5ZM14 4h5v16h-5Z')
 }
 function resetFilm(){orbit={};pressed('map',false);last=-1;quiet=0}
 function jump(t){
   resetFilm();playTime=cap(t,0,48);voice.currentTime=playTime;syncFilm()
 }
 async function toggle(){
   if(!voice.paused){pause();return}
   if(voice.ended||voice.currentTime>=47.98)jump(0)
   resetFilm()
   try{await voice.play()}catch{notice('请再点一次播放')}
   icon()
 }
 function clean(v){hidden=v;room.classList.toggle('clean',v);el('cleanBack').hidden=!v||!matchMedia('(pointer:coarse)').matches}
 function updateNav(n){Array.from(nav.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(n===j)))}
 function syncFilm(){
   let i=w.route.length-1;while(i>0&&w.route[i].start>playTime)i--
   if(last!==i){
     last=i;el('location').textContent=orbit.map?'定福庄 · 全景':w.route[i].name
     let n=buttons.length-1;while(n>0&&buttons[n][1]>i)n--;updateNav(orbit.map?-1:n)
   }
   const caption=cc&&!orbit.map?cue.find(c=>c.start<=playTime&&c.end>playTime)?.text:''
   if(el('caption').textContent!==(caption||''))el('caption').textContent=caption||''
   el('now').textContent='00:'+String(Math.floor(playTime)).padStart(2,'0')
   el('done').style.width=100*playTime/48+'%';if(!seeking)slider.value=playTime
 }
 function stop(){walk.stop();el('ping').hidden=true}
 function enterWalk(to){
    pause();isWalk=true;clean(false);room.classList.add('walk');audio()
    if(to!==undefined)walk.warp(to)
    resetFilm();place='';size();refresh(performance.now());canvas.focus({preventScroll:true})
 }
 function cutTo(goal){
   stop();walk.warp(goal);place=''
   el('shade').animate([{backgroundColor:'#0c1018a3'},{backgroundColor:'transparent'}],{duration:260})
 }
 function enterGuide(){
    releaseLook();stop();clear();isWalk=false;audio();room.classList.remove('walk')
    clean(false);size();jump(0);toggle()
 }
 for(let [title,i,spot] of buttons){
   const b=document.createElement('button');b.textContent=title
   b.onclick=()=>{if(isWalk){cutTo(spot);canvas.focus({preventScroll:true})}else jump(w.route[i].start)}
   nav.append(b)
 }
 for(const s of w.route.slice(1)){let i=document.createElement('i');i.style.left=100*s.start/48+'%';el('cuts').append(i)}
 function refresh(now){
   let n=posLabel(),text=n>=0?data.spots[n].name:'定福庄校园'
   if(place!==text){
     el('spot').textContent=text;place=text
     updateNav([0,0,1,2,3,-1,-1,4,4,5,6,6][n]??-1)
   }
   if(walk.distance>4.5)tips=false
   const routing=!!walk.path.length
   el('tips').hidden=!tips||routing;el('routing').hidden=!routing
   if(routing){
     const m=Math.ceil(lengthOf(p,walk.path))
     el('remain').textContent=(walk.target.spot?.name||'目的地')+' · '+m+' 米'
   }
   if(!hidden)chart.radar(p,walk.path,now)
   if(!routing||hidden){el('ping').hidden=true;return}
   const dest=walk.target
   const point=new Vector3(dest.x,dest.y,dest.z+.06).project(w.camera)
   const ping=el('ping')
   ping.hidden=point.z>1||point.z<0||Math.abs(point.x)>.94||Math.abs(point.y)>.84||dist(p,dest)>23||!grid.line(p,dest)
   if(!ping.hidden){ping.style.left=(50+point.x*50)+'%';ping.style.top=(50-point.y*50)+'%'}
 }
 function render(){
   if(isWalk)return w.draw(0,{walk:p},elapsed)
   return w.draw(playTime,orbit,playTime+quiet)
 }
 function loop(now){
   const dt=stamp?Math.min(.07,(now-stamp)/1000):0;stamp=now
   if(!manual&&!document.hidden){
     if(!dialog){
       if(isWalk){elapsed+=dt;walk.tick(dt);sound.tick({...p,dt})}
       else{
         if(!voice.paused||voice.ended){playTime=Math.min(voice.currentTime,48);quiet=0}
         if(voice.paused)quiet+=dt
         syncFilm()
       }
       const info=render()
       if(isWalk)refresh(now)
       if(measure)stats.samples.push([now,p.x,p.y,p.z,info.triangles,isWalk?1:0])
     }
   }
   requestAnimationFrame(loop)
 }
 function close(){
    if(!dialog)return
    el(dialog).hidden=true;dialog='';ticket++;choice=null;route=[]
    for(const elem of [$('header'),$('#controls'),$('#cinema'),canvas])elem.inert=false
    returnFocus?.focus({preventScroll:true})
    if(resume&&!isWalk)voice.play().catch(()=>{});resume=false
 }
 function show(key){
    if(dialog){close();return}
    releaseLook();returnFocus=document.activeElement;dialog=key;resume=!voice.paused
    clear();pause();el(dialog).hidden=false
    for(const elem of [$('header'),$('#controls'),$('#cinema'),canvas])elem.inert=true
    $('#'+key+' [data-close]').focus()
    if(key==='manual')$('#manual .manualText').scrollTop=0
    if(key==='sheet')choose(walk.target||walk.anchors[walk.nearest()[0]])
 }
 async function choose(a){
    let local=++ticket
    choice=a;route=[]
    el('dest').textContent=a?.spot?.name||'地图选点'
    el('fly').disabled=!a;el('go').disabled=true
    el('metres').textContent=!a?'请选择校内空地':'计算路线中'
    Array.from(el('places').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(!!a&&a.spot===data.spots[j])))
    chart.draw(p,a)
    if(!a)return
    let path=await grid.plan(p,a)
    if(local!==ticket)return
    route=path
    let length=lengthOf(p,path)
    el('metres').textContent=!path.length?'无法步行到达':length<.65?'当前位置':Math.ceil(length)+' 米'
    el('go').disabled=!path.length||length<.65;chart.draw(p,a,route)
 }
 walk.anchors.forEach((a,j)=>{
   const b=document.createElement('button'),n=document.createElement('small')
   n.textContent=String(j+1).padStart(2,'0');b.append(n,a.spot.name);b.onclick=()=>choose(a);el('places').append(b)
 })
 el('plan').onclick=e=>{let {x,y,spot}=chart.target(e);choose(spot?walk.anchors[walk.find(spot)]:grid.nearby(x,y,11))}
 el('fly').onclick=()=>{let a=choice;close();if(a)cutTo(a)}
 el('go').onclick=()=>{const a=choice,q=route;close();if(a&&q.length)walk.run(q,a)}
 const readHash=installShare({room,canvas,show,render,notice,
   read:()=>isWalk?{type:'W',place,...p}:{type:orbit.map?'M':'G',place:el('location').textContent,time:playTime,...orbit},
   restore(view){
     const ground=view.type==='W'?grid.nearby(view.x,view.y,.18):null
     if(view.type==='W'&&!ground)return false
     resume=false;close();releaseLook();clear();stop();pause()
     if(ground){
       enterWalk(ground)
       Object.assign(p,{yaw:view.yaw,pitch:view.pitch,fov:view.fov})
       refresh(performance.now())
     }else{
       isWalk=false;audio();room.classList.remove('walk');clean(false);size();jump(view.time)
       const {time,type,...look}=view
       orbit={map:type==='M',...look}
       pressed('map',orbit.map);last=-1;syncFilm()
     }
     render();return true
   }
 })
 document.querySelectorAll('[data-close],.modal').forEach(b=>b.addEventListener('click',e=>{if(e.target===b)close()}))
 el('atlas').onclick=el('radar').onclick=()=>show('sheet');el('help').onclick=()=>show('manual')
 el('guide').onclick=enterGuide;el('back').onclick=()=>enterWalk()
 el('land').onclick=()=>enterWalk(guideStops[Math.max(last,0)])
 el('stop').onclick=stop;el('play').onclick=toggle
 el('cleanBack').onclick=()=>clean(false)
 el('reset').onclick=resetFilm
 el('map').onclick=()=>{if(orbit.map)return resetFilm();pause();orbit={map:true,pitch:.21,zoom:1.12};last=-1;pressed('map',true)}
 voice.onplay=voice.onpause=voice.onended=icon
 el('audio').onclick=()=>{
   voice.muted=!voice.muted;pressed('audio',!voice.muted);el('audio').setAttribute('aria-label',voice.muted?'开启声音':'静音')
   $('#audio path').setAttribute('d','M3 9h4l5-4v14l-5-4H3z'+(voice.muted?'M16 9l6 6m-6 0 6-6':'M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14'))
   audio();unlock()
 }
 el('cc').onclick=()=>{cc=!cc;pressed('cc',cc);el('caption').hidden=!cc;room.classList.toggle('with-cc',cc)}
 el('expand').onclick=async()=>{
   if(document.fullscreenElement)await document.exitFullscreen()
   else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen().catch(()=>notice('当前浏览器不支持全屏'))
   else notice('当前浏览器不支持全屏')
 }
 el('photo').onclick=()=>{
   render()
   canvas.toBlob(blob=>{
     if(!blob){notice('暂时无法保存照片');return}
     const link=document.createElement('a'),url=URL.createObjectURL(blob)
     link.href=url;link.download='中传·'+(isWalk?place:el('location').textContent)+'·'+Date.now()+'.png';link.click()
     setTimeout(()=>URL.revokeObjectURL(url),4000)
   },'image/png')
   el('flash').animate([{opacity:.37},{opacity:0}],{duration:230});notice('已拍摄校园照片')
 }
 const full=el('moreFull')
 function fullState(){
   full.hidden=!(document.fullscreenEnabled&&document.documentElement.requestFullscreen)
   full.textContent=document.fullscreenElement?'退出全屏':'进入全屏'
   el('expand').setAttribute('aria-label',full.textContent)
 }
 document.addEventListener('fullscreenchange',fullState)
 full.onclick=el('expand').onclick
 fullState()
 slider.onpointerdown=()=>{seeking=true;prior=!voice.paused;pause()}
 const release=()=>{if(!seeking)return;seeking=false;if(prior&&playTime<47.98)toggle()}
 slider.oninput=()=>jump(+slider.value);slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=release
 const resetSeek=bindSeek(slider,()=>{seeking=true;prior=!voice.paused;pause()},value=>{slider.value=value;jump(value)},release)
 const fingers=new Map()
 const apart=()=>{const [a,b]=[...fingers.values()];return Math.hypot(b.x-a.x,b.y-a.y)}
 function zoom(f){if(isWalk)p.fov=cap(p.fov*f,32,77);else{pause();orbit.zoom=cap((orbit.zoom||1)*f,orbit.map?.21:.48,orbit.map?1.46:1.48)}}
 function dragFilm(e,dx,dy){
   if(orbit.map&&(e.shiftKey||e.buttons===2)){
      orbit.x=cap((orbit.x||0)-dx*660,-270,280);orbit.y=cap((orbit.y||0)+dy*440,-340,340)
   }else{
     const circles=orbit.map||[0,5,6].includes(last)
     const lim=orbit.map?1e5:last===6?.41:circles?.25:.32
     orbit.yaw=cap((orbit.yaw||0)-dx*(orbit.map?3.3:1.19),-lim,lim)
     orbit.pitch=cap((orbit.pitch||0)+dy*.84,orbit.map?-.40:circles?-.073:-.156,orbit.map?.74:circles?.28:.16)
   }
 }
 let freeLook=false
 const locked=()=>document.pointerLockElement===canvas||freeLook
 function updateLook(){
   room.classList.toggle('looking',locked());fingers.clear()
   if(locked()){tips=false;notice('移动鼠标环视，按 Esc 释放鼠标')}
 }
 function releaseLook(){
   if(document.pointerLockElement===canvas)document.exitPointerLock()
   if(freeLook){freeLook=false;updateLook()}
 }
 function fallback(){
    if(isWalk&&!dialog&&!locked()){freeLook=true;updateLook()}
 }
 function lockLook(){
   if(locked()){releaseLook();return}
   if(!canvas.requestPointerLock)return fallback()
   try{canvas.requestPointerLock()?.catch(fallback)}catch{fallback()}
 }
 document.addEventListener('pointerlockchange',()=>{freeLook=false;updateLook()})
 document.addEventListener('pointerlockerror',fallback)
 document.addEventListener('mousemove',e=>{
   if(locked()&&isWalk&&!dialog){
     const f=p.fov*.00255/54
     const [x,y]=axes(e.movementX,e.movementY);walk.face(x*f,-y*f)
   }
 })
 canvas.onpointerdown=e=>{
   if(locked()||dialog||fingers.size>=2)return
   if(!isWalk)pause()
   canvas.setPointerCapture(e.pointerId);dragged=fingers.size>0
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,dist:0})
 }
 canvas.onpointermove=e=>{
   if(!fingers.has(e.pointerId))return
   const old=fingers.get(e.pointerId),len=fingers.size===2?apart():0,x=e.clientX,y=e.clientY
   let d=old.dist+Math.hypot(x-old.x,y-old.y)
   fingers.set(e.pointerId,{x,y,dist:d})
   if(len){zoom(len/Math.max(1,apart()));return}
   if(d<4&&!dragged)return
   dragged=true
   const [moveX,moveY]=axes(x-old.x,y-old.y)
   const dx=moveX/canvas.clientWidth,dy=moveY/canvas.clientHeight
   if(isWalk){
      const sensitivity=cap(canvas.clientWidth/canvas.clientHeight*1.61,e.pointerType==="touch"?1.87:.55,2.72)*p.fov/54
      walk.face(-dx*sensitivity,dy*1.37*p.fov/54)
   }else dragFilm(e,dx,dy)
 }
 canvas.onpointerup=e=>{
   if(isWalk&&finger===null&&!dialog&&e.button===0&&(locked()||fingers.has(e.pointerId)&&!dragged&&fingers.size===1)){
      const hit=locked()?w.pick(.5,.5):w.pick(...point(canvas,e))
      const to=hit&&hit.up>.62?grid.nearby(hit.x,hit.y,.65):null
      if(to&&Math.abs(hit.z-to.z)<.31)walk.go(to)
      else notice('请轻点地面，或在地图上选点')
   }
   fingers.delete(e.pointerId)
 }
 canvas.onlostpointercapture=canvas.onpointercancel=e=>fingers.delete(e.pointerId)
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(.0012*cap(e.deltaY,-230,230)))}
 canvas.ondblclick=()=>{if(isWalk){p.pitch=.035;p.fov=54;stop()}else resetFilm()}
 canvas.oncontextmenu=e=>e.preventDefault()
 const pad=el('stick'),nub=$('#stick div')
 let finger=null
 function steer(e){
    if(e.pointerId!==finger)return
    stickInput(e,pad,nub,walk.stick)
 }
 pad.onpointerdown=e=>{
    if(!isWalk||dialog||finger!==null||e.button!==0)return
    e.preventDefault()
    finger=e.pointerId;pad.setPointerCapture(finger);steer(e)
 }
 pad.onpointermove=steer
 function center(){finger=null;restStick(pad,nub,walk.stick)}
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(e.pointerId===finger)center()}
 function clear(){
    if(finger!==null&&pad.hasPointerCapture(finger))pad.releasePointerCapture(finger)
    for(const key of fingers.keys())if(canvas.hasPointerCapture(key))canvas.releasePointerCapture(key)
    center();walk.clear();fingers.clear();dragged=false
 }
 setupScreen(()=>{clear();stamp=0;resetSeek();if(seeking)release()},size)
 window.addEventListener('pagehide',clear)

 window.addEventListener('blur',()=>{releaseLook();clear()})
 document.addEventListener('visibilitychange',()=>{clear();if(document.hidden)pause();audio()})
 addEventListener('keyup',e=>walk.keys.delete(e.code))
 addEventListener('keydown',e=>{
   if(e.altKey||e.metaKey||e.ctrlKey)return
   if(dialog){if(e.key==='Escape'||e.code==='KeyM'&&dialog==='sheet')close();return}
   if(e.code==='Escape'){if(locked())releaseLook();else if(hidden)clean(false);else if(!isWalk)enterWalk();else stop();return}
   if(isWalk&&keyCodes.has(e.code)){e.preventDefault();walk.keys.add(e.code);return}
   if(e.code==='Space'){e.preventDefault();if(!e.repeat){if(isWalk)stop();else toggle()}return}
   if(!isWalk&&e.target!==slider&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();jump(playTime+(e.key==='ArrowLeft'?-2:2));return}
   if(e.repeat)return

   if(e.code==='KeyG'&&isWalk)lockLook()
   if(e.code==='KeyM'&&isWalk)show('sheet')
   if(e.code==='KeyP')el('photo').click()
   if(e.code==='KeyF')el('expand').click()
   if(e.code==='KeyH')clean(!hidden)
   if(e.code==='Slash')show('manual')
 })
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();el('load').hidden=false;showFailure('图形连接已中断，请重新载入')})
 size();audio();render();refresh(0);readHash();el('load').hidden=true
 Object.assign(window,{world:w,walk,stats,sound,grid,player:{jump,toggle,pause,cutTo,enterGuide,enterWalk,render,refresh,show,close}})
 requestAnimationFrame(loop)
}
function showFailure(reason){
 status.textContent=reason;el('meter').hidden=true;el('retry').hidden=false;el('guideHint').textContent='若在应用内打开，可复制网址到 Safari 或 Chrome 中访问。'
}
el('retry').onclick=()=>location.reload()
main().catch(e=>{showFailure(/WebGL|context/i.test(String(e))?'当前浏览器无法启动 WebGL 2':'校园资源加载失败，请检查网络后重试');console.error(e)})
