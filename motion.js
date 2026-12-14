// Only a deliberate tap can start motion input. All samples remain on this device.
export function setupMotion({turn,getTurn}){
 const button=document.getElementById('motion'),status=document.getElementById('motionStatus')
 let active=false,serial=0,sign=0,desired=0,since=0,expiry=0,waiting=false
 function disable(){
   serial++;active=waiting=false;sign=since=0;clearTimeout(expiry)
   window.removeEventListener('devicemotion',sample)
   button.textContent='开启感应转屏';button.setAttribute('aria-pressed','false')
   status.textContent='默认跟随系统。锁定竖屏时，可开启感应或点顶部切换。'
 }
 function sample(e){
   if(!active||document.hidden)return
   if(innerWidth>innerHeight){disable();return}
   const a=e.accelerationIncludingGravity
   if(!a||![a.x,a.y,a.z].every(Number.isFinite))return
   const {x,y,z}=a,len=Math.hypot(x,y,z)
   if(len<7||len>12.6||Math.hypot(x,y)<5.4){since=0;return}
   if(!sign){
     if(Math.abs(y)<6||Math.abs(x)>3.8)return
     sign=Math.sign(y);clearTimeout(expiry)
     status.textContent='感应已开启。将手机向左或向右转，竖起即可恢复。'
   }
   let next
   if(Math.abs(x)>1.52*Math.abs(y))next=Math.sign(x)*sign
   else if(y*sign>1.6*Math.abs(x))next=0
   else {since=0;return}
   const now=performance.now()
   if(desired!==next||!since){desired=next;since=now;return}
   if(now-since>=360&&next!==getTurn())turn(next)
 }
 button.addEventListener('click',async()=>{
    if(active||waiting){disable();return}
    if(innerWidth>=innerHeight){status.textContent='请先竖起手机再开启。';return}
    const device=window.DeviceMotionEvent
    if(!device||!isSecureContext){status.textContent='当前浏览器不提供感应，请使用顶部横屏按钮。';return}
    waiting=true
    const id=++serial
    try{
      if(typeof device.requestPermission==='function'&&await device.requestPermission()!=='granted')throw Error()
      if(id!==serial||document.hidden)return
      active=true;waiting=false
      button.textContent='关闭感应';button.setAttribute('aria-pressed','true')
      status.textContent='请先把手机竖起，保持片刻。'
      window.addEventListener('devicemotion',sample)
      expiry=setTimeout(()=>{if(!sign){disable();status.textContent='未读到竖直方向，请竖起手机重试或点顶部横屏。'}},6500)
    }catch{if(id===serial){disable();status.textContent='未获动作权限，仍可点顶部横屏。'}}
 })
 window.addEventListener('pagehide',disable)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)disable()})
 window.addEventListener('resize',()=>{if(active&&innerWidth>innerHeight)disable()})
 return {disable}
}
