// Local, procedural sound for the walk. Coordinates and strides are in metres.
// All sources are built from noise, damped modes or pitch curves. No fetches.
const R=24000, tau=2*Math.PI
const {min,max,sqrt,hypot,sin,cos,exp,PI}=Math
const clamp=x=>min(1,max(0,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const rand=(a=0,b=1)=>a+(b-a)*Math.random()
const noise=()=>Math.random()*2-1

// Cut across the jets and the west, east and south banks. Multiple emitting
// points let the sound follow the waterline instead of snapping at a corner.
const jets=[[-12.9,-37.4],[-4.4,-44.1],[-2.9,-33.3]]
const banks=[[108.7,407.5],[109.4,389.4],[110.8,377.5],[122,392],
             [120,419],[131.8,404.2],[132,413.1],[131,-38],[342,36]]
const trees=[[-26,-44],[21,-25],[-28,9],[21,85],[-27,129],[14,141],[-20,180],
             [15,187],[131,393],[169,401],[99,412],[119,369],[149,362],
             [168,79],[250,130],[289,87],[185,41],[205,308],[72,289]]

// A short cosine join removes the boundary of a looping texture.
function finish(buffer,rms,loop=false){
  const a=buffer.getChannelData(0), N=a.length
  if(loop){
    const w=1440
    // The final 60 ms are patched with continuous noise from the middle.
    for(let i=0;i<w;i++){
      const t=PI*i/(2*w),b=a[(N>>1)+i]
      a[N-w+i]=a[N-w+i]*cos(t)+b*sin(t)
      a[i]=a[i]*sin(t)+a[(N>>1)+w+i]*cos(t)
    }
  }
  let ms=1e-12,pk=0
  for(let i=0;i<N;i++){const v=a[i];ms+=v*v;pk=max(pk,Math.abs(v))}
  const s=min(rms/sqrt(ms/N),.86/max(.001,pk))
  for(let i=0;i<N;i++)a[i]*=s
  return buffer
}

function texture(ctx,kind){
  const b=ctx.createBuffer(1,Math.floor(R*rand(4.4,6.3)),R),a=b.getChannelData(0)
  // Low-order coloured noise, with a high-pass below the body of each layer.
  let lo=0,mid=0,top=0,sub=0,rustle=0
  for(let i=0;i<a.length;i++){
    const w=noise()
    lo+=(w-lo)*.047
    mid+=(w-mid)*.24
    top+=(w-top)*.65
    sub+=(lo-sub)*.022
    rustle+=(noise()-rustle)*.00068
    if(kind===0)a[i]=lo-sub+.043*(mid-lo)+(.014+rustle)*(top-mid)
    if(kind===1)a[i]=(.43*(mid-lo)+.33*(top-mid))*(.83+rustle*8)
    if(kind===2)a[i]=.52*(lo-sub)+.74*(mid-lo)+.32*(top-mid)+.054*(w-top)
    if(kind===3)a[i]=.73*(lo-sub)+.28*(mid-lo)+.078*(top-mid)
  }
  return finish(b,.135,true)
}

function decay(t,rise,fall){
  return t<=0?0:(1-exp(-t/rise))*exp(-t/fall)
}

// Heel contact, sole flex, then a sliding toe release. Each tread gets a new
// excitation, variable contact timing and its own small scattering of grit.
function tread(ctx,surface,speed){
  const wood=surface===3, grass=surface===2, track=surface===7
  const b=ctx.createBuffer(1,Math.round(.39*R),R),a=b.getChannelData(0)
  const roll=rand(.080,.126)-min(.036,speed*.012)
  const sole=rand(76,95)*(wood?1.21:track?.83:1),timber=rand(163,203)
  const toe=rand(.66,1.24),dust=grass?32:track?3:wood?4:14
  const glide=rand(.037,.096),fray=rand(.73,1.26),res=rand(.86,1.38)
  let body=0,mid=0,top=0,s=0,soft=0,tone=0,grit=0,cloth=0
  for(let i=0;i<a.length;i++){
    const t=i/R,w=noise()
    body+=(w-body)*.056
    mid+=(w-mid)*.223
    top+=(w-top)*.735
    s+=(body-s)*.021
    const tap=decay(t,.005,.023*res), push=toe*decay(t-roll,.014,.046)
    const friction=decay(t,.008,.022)+fray*decay(t-glide,.022,.061)
    const resonant=sin(sole*t*tau+2.3*(1-exp(-48*t)))
    let v=(tap+.37*push)*(body-s)*1.84
    v+=resonant*(tap+.39*push)*(wood?.072:track?.080:grass?.023:.082)
    v+=(mid-body)*(tap+.6*push)*(wood?.69:track?.24:.53)
    v+=(top-mid)*friction*(grass?.25:wood?.063:track?.049:.141)
    if(wood){
      const ring=decay(t,.003,.038)+.34*decay(t-roll,.006,.033)
      v+=ring*(sin(t*tau*timber)+.39*sin(t*tau*timber*1.76)+.23*sin(t*tau*timber*2.49))*.365
    }
    soft+=(v-soft)*(grass?.61:wood?.47:.32)
    tone+=(soft-tone)*(grass?.7:.55)
    // A soft brush before the heel strike. The shoe and fabric stop at
    // slightly different times, reducing the percussive double-tap.
    const thread=noise()
    cloth+=(thread-cloth)*.34
    grit+=(cloth-grit)*.08
    const sweep=decay(t,.013,grass?.113:.081)+.92*decay(t-roll,.013,.045)
    const rub=(cloth-grit)*sweep*fray*(grass?.27:wood?.057:track?.078:.122)
    a[i]+=rub*min(1,(a.length-i)/1560)
    if(i+862<a.length)a[i+862]+=tone*min(1,(a.length-i-862)/840)
  }
  for(let j=0;j<dust;j++){
    const k=Math.round(rand(.029,roll+.112)*R)
    const strength=rand(.008,.025)*(grass?3.4:1.4)
    let prev=0
    for(let i=0;i<990;i++){
      prev+=(noise()-prev)*.68
      a[k+i]+=strength*prev*decay(i/R,.00081,grass?.009:.005)
    }
  }
  // Quiet diffuse ground reflections just behind the leading transient.
  if(!grass)for(let i=a.length-1;i>=1200;i--)a[i]+=.086*a[i-867]+.035*a[i-1176]
  return finish(b,wood?.026:grass?.015:track?.021:.022)
}

// The changing radius of a rising bubble gives each droplet a short glissando.
function droplets(ctx,jet){
  const b=ctx.createBuffer(1,Math.floor(.89*R),R),a=b.getChannelData(0)
  // A broad swash carries the much smaller, shorter air cavities.
  let slow=0,mid=0,hi=0
  for(let i=0;i<a.length;i++){
    const u=i/a.length
    const w=noise()
    slow+=.068*(w-slow)
    mid+=.181*(w-mid)
    hi+=.54*(w-hi)
    a[i]=((mid-slow)+(hi-mid)*(jet?.61:.36))*sin(PI*u)**2
  }
  for(let j=0,n=jet?31:15;j<n;j++){
    const start=Math.floor(rand(.05,.74)*R)
    const fq=jet?rand(760,2600):rand(400,1020)
    let g=rand(.10,.46),phase=0,step=tau*fq/R
    const fall=exp(-1/(rand(.0045,.015)*R)),slide=rand(.4,1.5)*step/R
    let wash=0
    for(let k=0;k<1460;k++){
      wash+=(noise()-wash)*.47
      phase+=step;step+=slide
      a[start+k]+=min(1,k/39)*g*(.76*sin(phase)+.42*wash)
      g*=fall
    }
  }
  return finish(b,.088)
}

function call(ctx){
  const b=ctx.createBuffer(1,Math.floor(R*.96),R),a=b.getChannelData(0)
  const f=rand(1940,2880),n=Math.random()<.62?2:3
  const bend=rand(.113,.235)
  let start=0
  for(let i=0;i<n;i++){
    const duration=rand(.108,.201),height=f*(i?rand(.82,1.026):1)
    let phase=0
    for(let k=0;k<duration*R;k++){
      const t=k/(duration*R)
      phase+=tau*height*(.898+bend*sin(4.2*t-.18)+.017*sin(18*t))/R
      const v=sin(phase)+.116*sin(phase*2+.4)+.042*noise()
      a[start+k]=v*sin(PI*t)**1.33*(i?.61:1)
    }
    start+=Math.round(R*(duration+rand(.045,.114)))
  }
  return finish(b,.13)
}

// unlock() is invoked from a user gesture. on() may run before unlock().
// capture() returns a shared post-fader MediaStream after unlock (null before).
// destroy() closes the context and ends the shared track.
export function makeSound(){
  let ctx,master,tap,clock,enabled=false,live=false,ended=false
  let lastX,lastY,step=0,left=1,quiet=0,nextBird=0,nextJet=0,nextLake=0,mod=0
  let loops=[],events=new Set(),beds
  const now=()=>ctx.currentTime

  // Use ordinary native nodes throughout. The audio thread only plays buffers,
  // smooths envelopes and pans. There is no ScriptProcessor or worklet.
  function emit(buffer,level,pan,loop=false,rate=1){
    let src=ctx.createBufferSource(),gain=ctx.createGain(),lr=ctx.createStereoPanner()
    src.buffer=buffer;src.loop=loop;src.playbackRate.value=rate
    gain.gain.value=level;lr.pan.value=pan
    src.connect(gain);gain.connect(lr);lr.connect(master)
    const item={src,volume:gain.gain,pan:lr.pan}
    events.add(item)
    src.onended=()=>{events.delete(item);src.disconnect();gain.disconnect();lr.disconnect()}
    src.start(now()+.002,loop?rand(0,buffer.duration*.89):0)
    return item
  }
  function set(item,vol,pan,time,fade=.096){
    if(Math.abs((item.v??-1)-vol)>.00007){
      item.v=vol;item.volume.setTargetAtTime(vol,time,fade)
    }
    if(vol>.00001&&Math.abs((item.p??-3)-pan)>.005){
      item.p=pan;item.pan.setTargetAtTime(pan,time,.052)
    }
  }
  function activate(){
    if(!ctx||ended||live===enabled)return
    const t=now()
    live=enabled
    master.gain.cancelScheduledValues(t)
    master.gain.setTargetAtTime(live?1.4:0,t,live?.051:.009)
    if(!live){
      for(const h of events){
        h.volume.cancelScheduledValues(t)
        h.volume.setTargetAtTime(0,t,.009)
        h.src.stop(t+.065)
      }
      loops=[];events.clear()
      return
    }
    if(!beds)beds=[0,1,2,3].map(k=>texture(ctx,k))
    for(const id of [0,0,1,1,2,2,2,3,3,3]){
      loops.push(emit(beds[id],0,0,true,rand(.846,1.135)))
    }
    nextBird=t+rand(3.2,7.7);nextJet=t+.12;nextLake=t+.27;mod=0
    step=0;quiet=1;lastX=lastY=undefined
  }
  function unlock(){
    if(ended)return Promise.resolve(false)
    try{
      if(!ctx){
        const Constructor=globalThis.AudioContext||globalThis.webkitAudioContext
        if(!Constructor)return Promise.resolve(false)
        ctx=new Constructor({latencyHint:'interactive'})
        master=ctx.createGain();master.gain.value=0
        master.connect(ctx.destination)
      }
      const resumed=ctx.resume()
      activate()
      return resumed.then(()=>ctx?.state==='running').catch(()=>false)
    }catch{return Promise.resolve(false)}
  }
  function on(active){enabled=!!active;activate()}
  function capture(){
    if(!ctx||ended||!ctx.createMediaStreamDestination)return null
    if(!tap){
      tap=ctx.createMediaStreamDestination()
      master.connect(tap)
      // A running silent source preserves the recording timeline when off.
      clock=ctx.createConstantSource()
      clock.offset.value=0
      clock.connect(tap)
      clock.start()
    }
    return tap.stream
  }

  function tick({x,y,z=1.6,yaw=0,speed=0,surface=1,dt=.016}){
    if(!live||!ctx||ctx.state!=='running'||!Number.isFinite(x+y+yaw+speed+dt+z))return
    const t=now()
    const move=lastX===undefined?0:hypot(x-lastX,y-lastY)
    lastX=x;lastY=y
    const jumped=move>max(1.4,dt*max(speed,1)*2.1)||dt>.44
    // Feet follow measured ground travel, so pushing into a wall stays quiet.
    if(!jumped&&move>.00005&&speed>.07){
      // Longer steps at the walker's faster navigation speeds keep a
      // believable cadence even while Shift is pressed (about 3 Hz).
      const stride=.478+.161*speed+.113*max(0,speed-1.7)
      if(quiet>.23)step=.62*stride
      quiet=0
      step+=move
      if(step>=stride){
        step%=stride;left=-left
        emit(tread(ctx,surface,speed),rand(.84,1.03)*(.78+.124*min(3,speed)),
             left*rand(.086,.162),false,rand(.93,1.06))
      }
    }else{
      quiet+=max(dt,0)
      if(jumped){step=0;mod=0}
    }
    if(t<mod)return
    mod=t+.036
    const c=cos(yaw),s=sin(yaw),hh=(z-.23)**2
    function relative([px,py],width,range){
      const dx=px-x,dy=py-y,r=sqrt(dx*dx+dy*dy+hh)
      const front=(s*dx+c*dy)/(r+1)
      return {r,origin:[px,py],width,range,pan:.87*(c*dx-s*dy)/sqrt(r*r+width*width),
              gain:(.835+.165*front)*smooth(1-r/range)/(1+(r/(range*.37))**2)}
    }
    // Keep turning sounds attached to their source for the whole call.
    for(const h of events)if(h.position){
      const [anchor,width,range,level]=h.position
      const p=relative(anchor,width,range)
      set(h,p.gain*level,p.pan,t,.058)
    }
    function spot(buffer,point,level){
      const h=emit(buffer,point.gain*level,point.pan)
      h.position=[point.origin,point.width,point.range,level]
    }
    const breeze=.78+.14*sin(.467*t+.021*x)+.104*sin(.841*t+.011*y)
    const rustle=.56+.43*sin(.816*t-.081*y)*cos(.53*t+.021*x)
    const wind=cos(yaw+.61)
    set(loops[0],.067*breeze,-.68+.21*wind,t)
    set(loops[1],.066*(1.51-breeze),.66+.23*wind,t)
    set(loops[2],.018*rustle*(1+.39*wind),.66*wind,t)
    set(loops[3],.017*(1.42-rustle),-.75*sin(yaw+.4),t)
    let nearestJet
    for(let k=0;k<3;k++){
      const point=relative(jets[k],4,49)
      set(loops[k+4],point.gain*(.127+.021*sin(t*1.52+k*2.1)),point.pan,t)
      if(!nearestJet||point.r<nearestJet.r)nearestJet=point
    }
    const water=banks.map(p=>relative(p,3,31)).sort((a,b)=>a.r-b.r)
    for(let k=0;k<3;k++){
      const peak=.5+.5*cos(t*(2.41+.47*k)+.51*sin(.826*t+k)+k*1.7)
      set(loops[7+k],water[k].gain*(.018+.112*peak*peak),water[k].pan,t)
    }
    if(nearestJet.gain>.047&&t>=nextJet){
      nextJet=t+rand(.22,.45)
      spot(droplets(ctx,true),nearestJet,.138)
    }
    if(water[0].gain>.084&&t>=nextLake){
      nextLake=t+rand(1.07,2.21)
      spot(droplets(ctx,false),water[0],rand(.092,.126))
    }
    if(t>=nextBird){
      nextBird=t+rand(9.7,23.8)
      const near=trees.filter(([bx,by])=>hypot(bx-x,by-y)<55)
      const pos=near.length?near[Math.floor(rand(0,near.length))]:
                           [x+rand(-24,24),y+rand(-24,24)]
      const bird=relative(pos,5,112)
      spot(call(ctx),bird,.070)
    }
  }
  function destroy(){
    if(ended)return
    on(false);ended=true
    if(clock)clock.stop()
    if(tap)tap.stream.getTracks().forEach(track=>track.stop())
    if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})
    beds=clock=tap=master=ctx=null
  }
  return {unlock,on,tick,capture,destroy}
}
