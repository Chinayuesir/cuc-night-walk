// screen coordinates -> game coordinates. The host viewport itself stays upright.
import {setupMotion} from './motion.js'
let turnAngle=0
const root=document.documentElement
const byId=id=>document.getElementById(id)
export function axes(x,y){
 return turnAngle>0?[y,-x]:turnAngle<0?[-y,x]:[x,y]
}
export function point(node,event){
 const box=node.getBoundingClientRect()
 const [u,v]=axes((event.clientX-box.left)/box.width-.5,(event.clientY-box.top)/box.height-.5)
 return [u+.5,v+.5]
}
export function stickInput(event,pad,nub,stick){
 const [u,v]=point(pad,event)
 // Linear physical travel over the entire radius. The first few pixels filter jitter.
 const x=u*2-1,y=v*2-1,r=Math.hypot(x,y)
 const dead=Math.min(.1,6/pad.clientWidth)
 const travel=Math.max(0,Math.min(1,(r-dead)/(1-dead)))
 const gain=travel
 const magnitude=gain/(r||1),visual=68*travel/(r||1)
 stick.x=x*magnitude;stick.y=-y*magnitude
 nub.style.transform='translate('+x*visual+'%,'+y*visual+'%)'
 const label=travel===0?'行走':travel<.38?'慢走':travel<.74?'行走':'快走'
 if(nub.textContent!==label)nub.textContent=label
 pad.style.setProperty('--travel',travel+'')
 pad.classList.toggle('pushing',travel>0)
}
export function restStick(pad,nub,stick){
 stick.x=stick.y=0
 nub.textContent='行走';nub.style.transform=''
 pad.style.removeProperty('--travel');pad.classList.remove('pushing')
}
export function setupScreen(reset,size){
 const room=byId('room'),toggle=byId('rotate')
 const normal=[byId('layout'),byId('sharing')],turned=byId('across')
 let format='',lastWide=null,frame=0,lockWidth=0
 function adjust(next,force=false){
   const width=root.clientWidth,height=root.clientHeight
   if(!width||!height)return
   const wide=width>height
   const input=document.activeElement
   const keyboard=input?.matches('input:not([type="range"]),textarea')&&Math.abs(width-lockWidth)<4
   if(keyboard&&lastWide!==null&&wide!==lastWide)return
   if(lastWide!==null&&wide!==lastWide)next=0
   const logicalWidth=next?height:width,logicalHeight=next?width:height
   const signature=[width,height,next].join(':')
   if(!force&&signature===format)return
   if(lastWide!==null&&(next!==turnAngle||wide!==lastWide||width!==lockWidth||force))reset()
   format=signature;lastWide=wide;lockWidth=width
   if(next!==turnAngle){
     turnAngle=next
     turned.media=next?'all':'not all'
     for(const sheet of normal)sheet.media=next?'not all':'all'
     root.classList.toggle('turned',!!next)
     root.classList.toggle('reverse',next<0)
   }
   room.style.width=next?logicalWidth+'px':''
   room.style.height=next?logicalHeight+'px':''
   room.dataset.shape=logicalWidth>logicalHeight?'wide':'tall'
   room.classList.toggle('compact',logicalWidth<=630)
   room.classList.toggle('narrow',logicalWidth<=371)
   room.classList.toggle('short',logicalHeight<=560)
   room.classList.toggle('smallWide',logicalWidth<818)
   const title=logicalWidth>logicalHeight?'竖屏':'横屏'
   toggle.textContent=title;toggle.title='切换为'+title
   toggle.setAttribute('aria-label',toggle.title);toggle.setAttribute('aria-pressed',String(!!next))
   if(frame)cancelAnimationFrame(frame)
   frame=requestAnimationFrame(()=>{frame=0;size()})
 }
 const refresh=()=>adjust(turnAngle)
 const turn=n=>adjust(n===1||n===-1?n:0)
 const motion=setupMotion({turn,getTurn:()=>turnAngle})
 toggle.addEventListener('click',()=>{
   motion.disable()
   turn(turnAngle?0:lastWide?-1:1)
 })
 const rotate=()=>adjust(turnAngle,true)
 window.addEventListener('resize',refresh)
 window.addEventListener('orientationchange',rotate)
 window.screen?.orientation?.addEventListener?.('change',rotate)
 window.visualViewport?.addEventListener('resize',refresh)
 window.addEventListener('pageshow',refresh)
 document.addEventListener('focusout',()=>requestAnimationFrame(refresh))
 if(typeof ResizeObserver==='function')new ResizeObserver(refresh).observe(root)
 ;[turned,...normal].forEach(link=>link.addEventListener('load',()=>requestAnimationFrame(size)))
 refresh()
}

// Native range thumbs in several WebViews continue tracking the physical X axis.
// Use the logical axis for rotated layouts, retaining keyboard control on the input.
export function bindSeek(slider,begin,seek,finish){
 const track=slider.parentNode
 let id=null
 const set=e=>seek(Math.max(0,Math.min(1,point(track,e)[0]))*Number(slider.max))
 function start(e,t=e){
   if(!turnAngle||id!==null)return
   if(e.cancelable)e.preventDefault()
   id=t.pointerId??t.identifier
   if(e.pointerId!=null)try{track.setPointerCapture(e.pointerId)}catch{}
   begin();set(t)
 }
 function move(e,t=e){
   if(id===null||id!==(t.pointerId??t.identifier))return
   if(e.cancelable)e.preventDefault()
   set(t)
 }
 function end(e,t=e){
   if(id===null||id!==(t.pointerId??t.identifier))return
   if(e.type==='pointerup'||e.type==='touchend')set(t)
   reset()
 }
 function reset(){if(id!==null){id=null;finish()}}
 if(window.PointerEvent){
   for(const [name,handler] of Object.entries({pointerdown:start,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end}))
      track.addEventListener(name,handler)
 }else{
   for(const [name,handler] of Object.entries({touchstart:start,touchmove:move,touchend:end,touchcancel:end}))
      track.addEventListener(name,e=>{for(let i=0;i<e.changedTouches.length;i++)handler(e,e.changedTouches[i])},{passive:false})
 }
 window.addEventListener('blur',reset)
 return reset
}
