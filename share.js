import qrcode from './lib/qrcode.js'

// Each field is [name, decimal scale, minimum, maximum, base-36 digits].
// Only the ground grid decides where the camera may stand.
const fields={
 W:[['x',1000,-800,800,4],['y',1000,-800,800,4],['yaw',5000,-3.142,3.142,3],['pitch',5000,-1.31,1.35,3],['fov',100,32,77,3]],
 G:[['time',100,0,48,3],['yaw',5000,-.41,.41,3],['pitch',5000,-.16,.28,3],['zoom',1000,.48,1.48,3]],
 M:[['time',100,0,48,3],['yaw',5000,-3.142,3.142,3],['pitch',5000,-.4,.74,3],['zoom',1000,.21,1.46,3],['x',10,-270,280,3],['y',10,-340,340,3]]
}
const checksum=s=>[...s].reduce((n,c)=>(n*31+c.charCodeAt(0))%1291,0).toString(36).padStart(2,'0').toUpperCase()
export function encode(view){
 let s=view.type
 for(const [k,scale,min,max,len] of fields[s]){
   let x=view[k]??(k==='zoom'?1:0)
   if(k==='yaw')x=Math.atan2(Math.sin(x),Math.cos(x))
   s+=Math.round((Math.min(max,Math.max(min,x))-min)*scale).toString(36).toUpperCase().padStart(len,'0')
 }
 return s+checksum(s)
}
export function decode(raw){
 const s=raw.trim().toUpperCase()
 if(!/^[WGM][0-9A-Z]{14,20}$/.test(s)||checksum(s.slice(0,-2))!==s.slice(-2))return null
 const result={type:s[0]};let i=1
 for(const [k,scale,min,max,len] of fields[s[0]]){
   const n=parseInt(s.slice(i,i+len),36)
   if(!Number.isFinite(n)||n>Math.round((max-min)*scale))return null
   result[k]=(n+Math.round(min*scale))/scale;i+=len
 }
 return i===s.length-2?result:null
}
function makeQR(canvas,url){
 const qr=qrcode(0,'M')
 qr.addData(url);qr.make()
 const n=qr.getModuleCount(),s=7
 const c=canvas.getContext('2d')
 canvas.width=canvas.height=(n+8)*s
 c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height)
 c.fillStyle='#0a1523'
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))c.fillRect((x+4)*s,(y+4)*s,s,s)
}
export function installShare({room,canvas,show,render,read,restore,notice}){
 const modal=document.createElement('section')
 modal.hidden=true;modal.id='sharePanel';modal.className='modal'
 modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','分享校园漫游')
 modal.innerHTML='<article><button data-close class="close" aria-label="关闭分享">×</button>'+
   '<div class="postcard"><img id="postPhoto" alt="当前校园取景，可长按保存"></div>'+
   '<div class="postBody"><small>定福庄　/　入夜</small><h2 id="postTitle"></h2>'+
   '<div id="sendView"><canvas id="postQR" aria-label="当前视角二维码"></canvas>'+
   '<div><p id="shareHint"></p><div class="postLine"><button id="sendLink" hidden>分享链接</button><button id="copyLink">复制链接</button></div></div></div>'+
   '<input readonly id="linkText" aria-label="当前视角链接" hidden>'+
   '<div class="postLine"><button id="sendPhoto" hidden>分享照片</button><button id="savePhoto" disabled>保存照片</button></div>'+
   '<details id="viewDetails"><summary>漫游视角码</summary>'+
   '<div class="postLine"><input id="ownCode" aria-label="我的漫游视角码" readonly><button id="copyCode">复制</button></div>'+
   '<form class="postLine"><input id="friendCode" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="24" placeholder="粘贴朋友的漫游视角码" aria-label="朋友的漫游视角码"><button>前往</button></form>'+
   '</details><p role="status" id="shareResult"></p></div></article>'
 room.append(modal)
 const by=id=>modal.querySelector('#'+id),msg=text=>by('shareResult').textContent=text
 const host=location.hostname
 const online=/^https?:$/.test(location.protocol)&&host&&!/^(localhost|.*\.localhost|127\..*|\[::1\]|0\.0\.0\.0)$/.test(host)
 const local=/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[f[cd]|\[fe80:)|\.local$/i.test(host)
 let link,photo,title,file,shot=0
 const shareable=data=>{
   try{return typeof navigator.share==='function'&&(navigator.canShare?navigator.canShare(data):!data.files)}catch{return false}
 }
 async function send(data,fail){
   msg('')
   try{await navigator.share(data)}
   catch(e){if(e.name!=='AbortError')msg(fail)}
 }
 by('sendLink').onclick=()=>send({title,url:link},'无法打开分享面板，请复制链接。')
 by('sendPhoto').onclick=()=>{if(file)send({files:[file],title},'请保存照片，或长按上方图片。')}
 by('savePhoto').onclick=()=>{
   if(!file)return
   const a=document.createElement('a');a.href=photo;a.download=file.name
   modal.append(a);a.click();a.remove();msg('如果未下载，可长按图片保存。')
 }
 async function copy(input,what){
   const done=()=>msg(what+'已复制')
   try{await navigator.clipboard.writeText(input.value);return done()}catch{}
   input.hidden=false;input.focus();input.select();input.setSelectionRange(0,input.value.length)
   try{if(document.execCommand('copy')){input.blur();if(input===by('linkText'))input.hidden=true;return done()}}catch{}
   msg('请长按选中的文字复制。')
 }
 by('copyLink').onclick=()=>copy(by('linkText'),'链接')
 by('copyCode').onclick=()=>copy(by('ownCode'),'漫游视角码')
 for(const id of ['linkText','ownCode'])by(id).onclick=e=>e.target.select()
 const apply=code=>{const view=decode(code);return view&&restore(view)}
 modal.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    if(!apply(by('friendCode').value))msg('请核对漫游视角码，六位环视码仅限小红书版使用。')
 }
 document.getElementById('share').onclick=()=>{
   const view=read(),code=encode(view),id=++shot
   title='定福庄 · 入夜 ｜ '+view.place
   by('postTitle').textContent=view.place
   by('ownCode').value=code;by('friendCode').value='';by('linkText').hidden=true
   by('viewDetails').open=!online;msg('')
   by('postQR').hidden=true;by('copyLink').hidden=!online
   by('sendLink').hidden=true
   if(online){
     link=location.origin+location.pathname+'#view='+code
     by('linkText').value=link
     by('sendLink').hidden=!shareable({title,url:link})
     try{makeQR(by('postQR'),link);by('postQR').hidden=false}catch{}
   }
   by('shareHint').textContent=!online?'这是本机预览。可以分享照片，或发视角码给有漫游版的朋友。':
      local?'仅限同一局域网。保持电脑上的体验窗口开启。':'扫码或打开链接，从这个视角开始游览。'
   if(photo)URL.revokeObjectURL(photo)
   file=photo=null
   by('postPhoto').removeAttribute('src');by('postPhoto').hidden=true
   by('sendPhoto').hidden=true;by('savePhoto').disabled=true
   show('sharePanel');modal.querySelector('.postBody').scrollTop=0
   render()
   canvas.toBlob(blob=>{
     if(shot!==id)return
     if(!blob){msg('当前取景无法保存，可复制视角码。');return}
     photo=URL.createObjectURL(blob)
     by('postPhoto').src=photo;by('postPhoto').hidden=false
     file=new File([blob],'中传·'+view.place+'.jpg',{type:'image/jpeg'})
     by('savePhoto').disabled=false
     by('sendPhoto').hidden=!shareable({files:[file],title})
   },'image/jpeg',.95)
 }
 function readHash(){
   if(location.hash.startsWith('#view=')&&!apply(location.hash.slice(6)))notice('这个视角已失效，请重新选择地点')
 }
 addEventListener('hashchange',readHash)
 return readHash
}
