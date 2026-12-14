import {plinths} from './plinth.js'
import {grove} from './grove.js'
import {finish} from './finish.js'
import * as T from './lib/three.module.js'
import {GLTFLoader} from './lib/loaders/GLTFLoader.js'
import {HDRLoader} from './lib/loaders/HDRLoader.js'
import {readParts} from './transfer.js'
async function campus(step){
 const decode=async()=>{
   try{
     const {MeshoptDecoder:m}=await import('./lib/meshopt_decoder.js')
     if(m.supported){await m.ready;return m}
   }catch{}
   return (await import('./lib/meshopt-reference.js')).MeshoptDecoder
 }
 const [buffer,decoder]=await Promise.all([readParts('campus',step),decode()])
 return new GLTFLoader().setMeshoptDecoder(decoder).parseAsync(buffer,'media/')
}

const sky=`
uniform sampler2D env;
vec3 scenery(vec3 d){
 vec2 st=vec2(atan(d.y,d.x)*0.15915494+.174,asin(clamp(d.z,-1.,1.))*.31831+.5);
 vec3 c=textureLod(env,st,1.1).rgb;
 c=1.-exp(-c*vec3(.017,.038,.091));
 return mix(vec3(.038,.055,.109),c+vec3(.009,.019,.043),smoothstep(-.08,.1,d.z)) + vec3(.175,.075,.034)*exp(-max(0.,d.z)*8.)*smoothstep(-.09,.018,d.z)*pow(max(0.,dot(d.xy,vec2(-.87,.49))),3.);
}
vec3 grade(vec3 c){
 c=max(c,vec3(0.));
 c=c*(1.5+c*.15)/(1.29*c+1.01);
 return clamp(1.04*pow(c,vec3(.478))-.032,0.,1.);
}`
const vs=`
attribute vec2 _surface;
varying vec3 P,N;
varying vec2 lightUV,tag;
uniform float t;uniform sampler2D palette;
void main(){
 vec4 p=vec4(position,1.);
 N=normal;
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;
 N=normalize(mat3(instanceMatrix)*normal);
 #endif
 int k=int(texelFetch(palette,ivec2(int(_surface.x*65535.+.5),2),0).x+.5);
 if(k==6)p.z=.218+(p.z-.218)*(1.+.102*sin(t*2.12+p.x*.46));
 P=p.xyz;
 lightUV=uv;
 tag=_surface*65535.;
 gl_Position=projectionMatrix*viewMatrix*p;
}`
const fs=sky+`
varying vec3 P,N;varying vec2 lightUV,tag;
uniform float t,pass,useReflect,aerial,onFoot;
uniform sampler2D roots;
uniform mat4 reflected;
uniform sampler2D palette,baked,ao,mirror,cloud;
uniform vec3 sun;
float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float tex(vec2 q){return texture2D(cloud,q/256.).r;}
float line(float f,float width){float x=abs(fract(f-.5)-.5),aa=fwidth(f);return (1.-smoothstep(width,width+aa+.0001,x))*clamp(1.-aa*1.5,0.,1.);}
vec3 refView(vec2 uv){
 vec4 s=reflected*vec4(P,1.);
 vec2 xy=.5+.5*s.xy/s.w+uv;
 return texture2D(mirror,clamp(xy,vec2(.004),vec2(.996))).rgb;
}
void main(){
 if(pass>.5 && P.z<.03)discard;
 int idx=int(tag.x+.5);
 vec4 kd=texelFetch(palette,ivec2(idx,0),0),em=texelFetch(palette,ivec2(idx,1),0),mf=texelFetch(palette,ivec2(idx,2),0);
 int k=int(mf.x+.5);
 vec3 n=normalize(N);vec3 E=normalize(cameraPosition-P);
 if(dot(E,n)<0.)n=-n;
 vec3 R=reflect(-E,n);
 float f=clamp(1.-abs(dot(n,E)),0.,1.),dist=length(cameraPosition-P);
 float lum=clamp(dot(n,sun),0.,1.);
 vec3 a=kd.rgb;
 vec2 q=abs(n.z)>.65?P.xy:vec2(abs(n.y)>abs(n.x)?P.x:P.y,P.z);
 float broad=tex(q*1.51),small=tex(q*17.),fine=tex(q*122.);
 float stone=(broad-.5)*.145+(small-.5)*.165+(fine-.5)*.30;
 vec3 ambient=mix(vec3(.059,.073,.114),vec3(.17,.255,.436),.45+.5*n.z)+vec3(.056,.051,.05)*lum;
 vec3 L=ambient;
 float occ=1.;
 if(lightUV.x>.00001){
    vec3 l=texture2D(baked,lightUV).rgb;
    occ=texture2D(ao,lightUV).r;
    L=ambient*.49+min(vec3(4.5),l*l*8.)*.82;
    L*=mix(.43,1.,smoothstep(.0,.87,occ));
 }
 if(k==3||k==9||k==0){
    a*=1.+stone*.56;
    if(k==9 && mf.w<.5 && P.y>430. && P.z>1. && abs(n.z)<.3 && !(P.x>113.8 && P.x<126.2) && !(P.x>146. && P.x<158.)){
       float joints=max(line(q.x/1.32,.004),line(q.y/.71,.006));
       a*=1.-.18*joints;
    }
 } else if(k==4){
    vec2 b=q/vec2(.267,.091);b.x+=mod(floor(b.y),2.)*.5;
    a*=1.+stone+.13*(hash(floor(b))-.5)*(1.-smoothstep(12.,64.,dist));
    a=mix(a,vec3(.26,.20,.17),max(line(b.x,.018),line(b.y,.044))*.49);
 } else if(k==5){
    L=mix(L,vec3(.36,.31,.238),.54)*(.51+.65*smoothstep(.08,8.,P.z)+.32*lum);
    a*=.83+.39*broad;
 } else if(k==8)a*=.77+.38*tex(vec2(q.x*84.,q.y*3.));
 // Small luminaires and metal joints use the adjacent virtual skylight.
 vec3 c=a*L*vec3(.68,.68,.77);
 if(k==5)c*=.72;
 if(P.z<4.0&&P.y>171.&&P.y<196.&&abs(P.x+4.4)<5.){
   vec2 d=vec2(abs(abs(P.x+4.4)-3.1),mod(P.y-1.2,4.)-2.);
   c+=.38*a*vec3(1.,.54,.19)*exp(-dot(d,d)*.92);
 }
 if(k==1||k==7){
    vec3 r=normalize(R+vec3(broad-.5,0.,small-.5)*.022);
    vec3 skyCol=scenery(r);
    vec3 g=skyCol*vec3(.22,.34,.47)+a*.081;
    vec2 grid=vec2((abs(n.y)>.6?P.x:P.y)+(P.y>424.?P.y*.22:0.),P.z);
    vec2 units=vec2(P.y>424.?3.84:4.7,P.y>424.?4.045:3.56);
    vec2 cell=(grid-vec2(0.,P.y>424.?.9:1.26))/units;
    float seed=hash(floor(cell));
    vec2 eye=vec2(abs(n.y)>.6?E.x:E.y,E.z);
    vec2 win=fract(cell-eye*.31);
    float room=smoothstep(.681,.724,seed);
    float rack=step(.53,win.y)+.42*step(win.y,.53)*(.37+.54*step(.38,fract(win.x*5.6)));
    float curtain=1.-.56*line(win.x*11.,.08);
    float strips=line(win.y*5.-.03,.056)*smoothstep(.40,.73,win.y);
    float falloff=1.-smoothstep(0.,195.,dist);
    if(k==1){
      vec3 lamp=mix(vec3(.48,.74,.95),vec3(1.,.611,.29),smoothstep(.755,.88,seed));
      c=mix(g*.41+a*.065,g*.86,smoothstep(-.2,.65,r.z));
      c+=lamp*room*(.12+.62*rack+strips*1.35)*(.34+.66*win.y)*curtain*(.32+.8*falloff);
      c+=vec3(.041,.066,.087)*strips;
    }else c=mix(c,g,.66);
    if(k==7 && abs(n.z)<.38 && ((P.y>187.&&P.y<199.&&abs(P.x+4.3)<4.4&&P.z<5.65)||(P.y>436.&&P.y<445.&&P.x>140.&&P.x<166.&&P.z<5.5))){
        float aisle=fract(grid.x*.33-E.x*.22);
        float bar=(.37+.42*smoothstep(.04,.17,aisle)+.21*smoothstep(.81,.87,aisle))*(1.-.38*line(win.x*7.,.064));
        float doorShade=smoothstep(.04,.5,P.z);
        float trim=smoothstep(3.2,3.9,P.z)*line(P.z*2.1-E.z*.9,.045);
        float ceiling=smoothstep(2.6,4.38,P.z-E.z*.4);
        float seat=(1.-smoothstep(1.12,1.57,P.z-E.z*.48))*(1.-step(.8,aisle));
        c+=vec3(.59,.24,.064)*bar*doorShade*(.32+ceiling*.58+trim*1.74)*(1.-.85*seat);
        c+=vec3(.075,.056,.04)*line(P.z*1.355,.014);
    }
    c+=skyCol*pow(f,3.)*.26;
 }else if(k==2){
    if(pass>.5)discard;
    vec2 uv=q*vec2(2.1,8.7);
    float w=tex(uv+vec2(.58*t,-.25*t))-.5;
    float w2=tex(uv*3.6+vec2(-t,.69*t))-.5;
    float w3=tex(uv*.45+vec2(.12*t,.38*t))-.5;
    vec2 off=vec2(.005*w2,.027*w+.021*w2+.025*w3);
    vec3 m=scenery(R);
    if(useReflect>.001){
       vec2 shift=vec2(.00078,.00134);
       m=mix(m,.5*refView(off)+.25*refView(off+shift)+.25*refView(off-shift),useReflect);
    }
    c=vec3(.002,.009,.014)+mix(vec3(.016,.03,.064),m,.57+.39*pow(f,2.))*(.62+.24*w3+.32*f);
    if(P.y<0.){
       vec2 delta=P.xy-vec2(-6.71,-38.24);
       float angle=atan(delta.y,delta.x);
       float point=floor(angle*3.8197186+.5)*.26179939;
       float arc=length(delta-4.84*vec2(cos(point),sin(point)));
       float atten=exp(-arc*1.92);
       float bubble=.32+.19*sin(arc*28.-t*9.5+point*7.)+.56*tex(delta*19.+vec2(.25,t*3.));
       c+=vec3(.23,.49,.65)*atten*bubble+vec3(.003,.031,.051)*(.9+w);
    }
 }else if(k==6){
    float layer=tex(q*17.-vec2(.9,5.)*t);
    c=a*(.14+.95*layer*layer);
 }
 else if(k==3&&n.z>.8){
    float puddle=smoothstep(.11,.83,tex(q*.89)*.69+.31*small);
    if(pass<.5&&useReflect>.001)c=mix(c,refView(vec2(.004*(fine-.5),stone*.063)),useReflect*(.08+.63*pow(f,3.))*(.37+.63*puddle));
    c*=.91+.18*puddle;
    if(P.y>393.&&P.y<397.&&P.x>153.&&P.x<158.){
        vec2 d=P.xy-vec2(155.55,396.);
        c*=1.-.55*exp(-pow(abs(d.x*.97),2.)-pow(abs((d.y-.25*d.x)*4.6),2.));
    }
 }else if(k!=5 && k!=11){
    c+=scenery(R)*((.028+mf.y*.18)*(1.-kd.a)+pow(f,4.)*.065);
 }
 c+=em.rgb*em.a*(k==6?.27:.83);
 if(mf.w==2.){
    vec2 qst=P.xy/vec2(77.,65.);
    vec2 street=abs(fract(qst)-.5);
    c=vec3(.014,.023,.045)*(.69+.45*tex(P.xy*.087));
    c+=vec3(.022,.018,.014)*(.45+.55*tex(qst*11.))*(1.-smoothstep(.076,.117,min(street.x,street.y)));
 }
 if(P.y<0.&&abs(P.x)<9.&&P.z<8.6&&P.z>2.8)c*=.71;
 if(mf.z==2.){
    vec3 rim=vec3(1.,.76,.46);
    vec3 H=normalize(E+normalize(vec3(-.72,-.21,1.)));
    c+=a*vec3(.7,.59,.50)*(.69+.51*max(dot(n,H),0.));
    c+=rim*(.39*pow(max(dot(n,H),.0),31.)+pow(f,4.)*.09);
 }
 if(mf.z==3.){
    float mow=.73+.19*tex(q*.5)+.05*tex(q*9.)+.16*fine;
    c=mix(c,vec3(.038,.136,.062),.17)*mow*.7;
 }
 if(onFoot>.5){
    if((idx==76||idx==79||idx==87||idx==88||k==5||idx==78)&&P.z<19.){
      vec4 bed=texture2D(roots,(P.xy+vec2(160.,126.))/768.);
      vec3 amber=vec3(1.,.55,.24);
      float height=max(P.z,0.);
      float spread=bed.g*(1.-smoothstep(1.47,8.,height));
      float core=smoothstep(.07,.97,bed.b);
      if(idx==76||idx==78||idx==79){
        float granule=tex(q*vec2(34.,44.))-.5;
        if(idx==76){
          float hummock=tex(q*.58);
          float tuft=tex(vec2(q.x*22.+3.*small,q.y*41.+.95*small));
          float edge=smoothstep(.19,.43,bed.a+stone*.35);
          c=mix(c*vec3(1.07,1.43,1.45),vec3(.032,.022,.019),edge);
          c*=.56+.52*hummock+.37*tuft+.51*stone+.27*granule;
          c+=vec3(.067,.043,.009)*smoothstep(.69,.82,small)*smoothstep(.38,.78,broad);
        }else if(idx==79){
          c*=1.+.85*stone+.52*granule;
          c+=vec3(.014,.017,.02)*smoothstep(.58,.97,f)*smoothstep(.16,.93,broad);
        }
        c+=amber*(spread*(.069+.14*stone+.038*small)+.22*core);
        c*=1.-(.78+.16*broad)*bed.r;
        c+=amber*(.96*smoothstep(.56,.81,bed.b));
      }else if(idx==87||idx==88){
        float furrow=tex(vec2((P.x+P.y)*46.+1.1*broad,P.z*2.));
        c*=1.45+.82*furrow+.63*stone;
        c+=amber*spread*(.026+.28*furrow)*(.56+.44*lum);
        c*=.52+.48*smoothstep(.0,.47,height);
      }else{
        c*=1.21+.21*lum;
        c+=a*amber*spread*(.67+.38*abs(n.z));
      }
    }
    if(idx==83||idx==85){
       float turf=tex(q*vec2(41.,86.));
       float furrows=tex(q*vec2(4.6,.41));
       c=mix(c,vec3(.031,.094,.054),.32)*(.57+.38*broad+.22*furrows+.24*turf+.42*stone);
    }
    if(idx==82)c*=.53+.38*small+.49*stone;
    if((idx==69||idx==68||idx==42||idx==46)&&P.y>250.&&P.y<363.&&abs(n.z)<.4){
       float X=abs(n.y)>.6?P.x:P.y;
       float room=hash(floor(vec2(X/4.16,P.z/3.6)));
       float bars=max(line(X/1.22,.011),line(P.z/.85,.018));
       vec3 warm=mix(vec3(.089,.137,.195),vec3(.54,.286,.113),smoothstep(.68,.79,room));
       c+=warm*(.092+.56*smoothstep(.61,.74,room))*(.51+.45*fract(P.z/3.6))*(1.-.54*line((X-E.x*.63)*5.,.068));
       c*=1.-.71*bars;
    }
 }
 if(mf.z==5.){c+=vec3(.56,.231,.082)*(.33+.49*smoothstep(1.,3.92,P.z));}
 if(mf.z==6.)c*=.5;
 if(k==1 && P.z>31.)c+=vec3(.007,.012,.021);
 if(k==3 && P.z<.45 && P.y<0.)c*=.78;
 if(k==1 && P.y>439.7 && P.y<440.15 && P.x>138.25 && P.x<149. && P.z>2.97 && P.z<5.6){
    float z=P.z-E.z*.56;
    float section=fract((P.x-E.x*.42)*.664);
    c+=vec3(.47,.239,.096)*(.35+.65*smoothstep(2.97,5.51,z))*(.48+.52*smoothstep(.1,.19,section));
 }
 if(k==7 && P.y>436. && P.y<442. && P.z<6.)c+=vec3(.18,.082,.027)*smoothstep(.43,5.8,P.z);
 if(k==9&&P.y>432.)c*=vec3(1.22,1.16,1.05);
 
 if(pass>.5&&k==3)discard;
 if(aerial>.5 && mf.w!=2. && mf.z!=1. && P.z>-.19){
   if(mf.z==3.)c*=.57;
   else if(k!=2)c=c*1.43+vec3(.012,.026,.028);
 }
 float haze=1.-exp(-pow(max(0.,dist*(mf.z==1.?.61:1.)-18.)*.00263,1.66));
 c=mix(c,vec3(.064,.087,.148),haze*(1.-aerial*.96));
 if(pass>.5)gl_FragColor=vec4(c,1.);else gl_FragColor=vec4(grade(c),1.);
}
`
const vec=(...v)=>new T.Vector3(...v)
export async function create(canvas,step){
 const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false})
 const compose=finish(renderer);const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,16/9,.055,1800),reflect=new T.PerspectiveCamera()
 const texLoader=new T.TextureLoader(),get=s=>fetch('media/'+s).then(r=>r.json())
 const [data,model,skyTex,light,ao,route]=await Promise.all([get('data.json'),campus(step),new HDRLoader().loadAsync('media/kloppenheim_06_puresky.hdr'),texLoader.loadAsync('media/light.png'),texLoader.loadAsync('media/occlusion.png'),get('route.json')])
 for(const m of [light,ao]){m.flipY=false;m.generateMipmaps=false;m.minFilter=T.LinearFilter;m.colorSpace=T.NoColorSpace}
 ao.format=T.RedFormat
 skyTex.wrapS=T.RepeatWrapping;skyTex.generateMipmaps=true;skyTex.minFilter=T.LinearMipmapLinearFilter
 const count=data.materials.length,values=new Float32Array(count*12)
 data.materials.forEach((m,i)=>{
  values.set([...m.base,m.rough],4*i);values.set([...m.emission,m.glow],4*(count+i));values.set([m.kind,m.metal,m.name.startsWith('远城')?1:m.name.startsWith('单车')?2:m.name.includes('草皮')?3:m.name.includes('大堂无框')?4:m.name.includes('玻璃 · 入口')?5:m.name.includes('馆舍 · 深古铜字')?6:0,m.name.includes('玫瑰花岗')?1:['展台','台座'].includes(m.name)?2:0],4*(2*count+i))
 })
 const palette=new T.DataTexture(values,count,3,T.RGBAFormat,T.FloatType);palette.needsUpdate=true
 const noise=new Uint8Array(256*256);let seed=7777
 for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed>>>24}
 const cloud=new T.DataTexture(noise,256,256,T.RedFormat);cloud.wrapS=cloud.wrapT=T.RepeatWrapping;cloud.generateMipmaps=true;cloud.minFilter=T.LinearMipmapLinearFilter;cloud.magFilter=T.LinearFilter;cloud.needsUpdate=true
 const target=new T.WebGLRenderTarget(1024,576,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType})
 const uniforms=Object.fromEntries(Object.entries({env:skyTex,mirror:null,baked:light,ao,palette,cloud,roots:grove(data),onFoot:0,aerial:0,sun:vec(-.68,-.64,.35).normalize(),t:0,pass:0,useReflect:0,reflected:new T.Matrix4()}).map(([k,value])=>[k,{value}]))
 const mat=new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms,side:T.DoubleSide})
 const skyMesh=new T.Mesh(new T.SphereGeometry(1200,48,24),new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,fragmentShader:sky+`varying vec3 d;uniform float pass;void main(){vec3 c=scenery(normalize(d));gl_FragColor=vec4(pass>.5?c:grade(c),1.);}`}))
 skyMesh.frustumCulled=false;skyMesh.renderOrder=100;scene.add(skyMesh)
 const guides=plinths(scene)
 const trees=[],solid=[]
 model.scene.traverse(obj=>{
    if(!obj.isMesh)return
    let idx=obj.userData.part,m=data.meshes[idx],g=obj.geometry
    if(!g.getAttribute('_surface'))throw Error('Missing material index')
    if(!m.inst){
      let a=new T.Mesh(g,mat);scene.add(a);a.name=m.name
      solid.push({mesh:a,box:new T.Box3(vec(...m.lo),vec(...m.hi)),m});return
    }
    const inst=new T.InstancedMesh(g,mat,m.inst.length)
    inst.frustumCulled=false;inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const list=m.inst.map(e=>({matrix:new T.Matrix4().fromArray(e),bound:new T.Sphere(vec(e[12],e[13],e[14]+6),11)}))
    scene.add(inst);trees.push({inst,list,m})
 })
 for(let part of trees){
    if(part.m.tri<=100000)continue
    const proxy=trees.find(x=>x.m.tri<20000&&x.m.name.slice(2,4)===part.m.name.slice(2,4))
    part.proxy=new T.InstancedMesh(proxy.inst.geometry,mat,part.list.length)
    part.proxy.frustumCulled=false;part.proxy.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(part.proxy)
 }
 // Use only the coarse woody structure high above the campus.
 const canopy=[]
 for(const part of trees){
   const src=part.proxy?.geometry||part.inst.geometry
   const keep=[],idx=src.index.array
   for(let i=0;i<idx.length;i+=3){
     if(((i*48271)%127)<13)keep.push(idx[i],idx[i+1],idx[i+2])
   }
   const g=new T.BufferGeometry()
   for(const name of Object.keys(src.attributes))g.setAttribute(name,src.attributes[name])
   g.setIndex(keep)
   const p=new T.InstancedMesh(g,mat,part.list.length)
   part.list.forEach((e,i)=>p.setMatrixAt(i,e.matrix));p.visible=false;scene.add(p);canopy.push(p)
 }
 const pos=vec(),aim=vec(),up=vec(0,0,1),frustum=new T.Frustum(),temp=new T.Matrix4()
 let current=0,first=0
 function resize(w,h){
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
 }
 function draw(time,control={},phase=time){
   let shot=route.length-1;while(shot>0&&route[shot].start>time)shot--
   const track=route[Math.max(0,shot)],key=track.keys
   const j=Math.min(63.999999,Math.max(0,(time-track.start)*64/track.duration)),p=key[Math.floor(j)],q=key[Math.ceil(j)],s=j%1
   const blend=(a,b)=>a+(b-a)*s
   pos.fromArray(p[0]).lerp(vec(...q[0]),s);aim.fromArray(p[1]).lerp(vec(...q[1]),s)
   let focal=blend(p[2],q[2]),dy=blend(p[3],q[3])
   if(control.map){pos.set(360,-250,470);aim.set(81,204,2);focal=26;dy=0}
   const cam=control.map,walk=control.walk
   guides.visible=!!walk
   const turns=control.yaw||0,elev=control.pitch||0
   const delta=pos.clone().sub(aim),len=delta.length(),ang=Math.atan2(delta.y,delta.x)+turns
   const pitch=T.MathUtils.clamp(Math.asin(delta.z/len)+elev,-1.38,1.52)
   const d=len*(cam?control.zoom||1:1)
   if(cam)aim.add(vec(control.x||0,control.y||0,0))
   const dvec=vec(Math.cos(ang)*Math.cos(pitch),Math.sin(ang)*Math.cos(pitch),Math.sin(pitch))
   if(cam||[0,5,6].includes(shot)){
     pos.copy(aim).addScaledVector(dvec,d)
     pos.z=Math.max(cam?67:shot===6?.56:12,pos.z)
   }else{
     // Pivot at the real optical centre along the bridge and the wooded approaches.
     aim.copy(pos).addScaledVector(dvec,-d)
   }
   if(walk){
     const {x,y,z,yaw,pitch:tilt}=walk
     const cs=Math.cos(tilt)
     pos.set(x,y,z)
     aim.set(x+Math.sin(yaw)*cs,y+Math.cos(yaw)*cs,z+Math.sin(tilt))
     dy=0
   }
   camera.position.copy(pos);camera.up.copy(up);camera.lookAt(aim)
   camera.aspect=canvas.width/canvas.height
   const aspect=camera.aspect
   const fit=walk||cam||aspect>=1?1:[1.12,1.08,1.04,1.20,1.28-.20*j/64,1.10,1.13,1.12,1,.86,1.04,1.08][shot]*Math.min(1.55,Math.max(1,.795/aspect))
   camera.fov=T.MathUtils.radToDeg(2*Math.atan(18*fit*(cam?1:control.zoom||1)/focal/Math.max(1.1,aspect)))
   if(walk)camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan((walk.fov||54)*Math.PI/360)*Math.max(1,Math.min(1.42,1.55/aspect))))
   camera.near=walk?.236:cam?2.0:.43;camera.updateProjectionMatrix()
   camera.projectionMatrix.elements[9]=2*dy*Math.min(aspect,2.25)
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
   camera.updateMatrixWorld(true)
   frustum.setFromProjectionMatrix(temp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   let used=0
   const eye=walk?pos:vec(...key[32][0]),cut=walk?102:[130,81,71,60,69,168,66,97,52,48,82,103][shot]||90
   for(const p of canopy)p.visible=!!cam
   for(const {inst,list,m,proxy} of trees){
       if(cam){inst.visible=false;if(proxy)proxy.visible=false;continue}
       let k=0,b=0
       for(let ent of list)if(frustum.intersectsSphere(ent.bound)){
          const dist=ent.bound.center.distanceTo(eye)
          if((!cam&&dist>cut)||(cam&&m.tri>20000&&!proxy))continue
          if(walk && proxy)ent.high=dist<(ent.high?18.7:15.6)
          if(proxy&&(walk?!ent.high:cam||dist>17.8)){proxy.setMatrixAt(b++,ent.matrix);continue}
          inst.setMatrixAt(k++,ent.matrix)
       }
       inst.count=k;inst.visible=k>0;used+=k*m.tri;inst.instanceMatrix.needsUpdate=true
       if(proxy){proxy.count=b;proxy.visible=b>0;proxy.instanceMatrix.needsUpdate=true;used+=b*11200}
   }
   for(const a of solid){
     const d=a.box.distanceToPoint(eye),detail=a.m.tri>14000&&a.box.max.distanceTo(a.box.min)<34
     a.mesh.visible=!(walk&&a.m.name.includes("桥南枝梢"))&&d<(a.m.name.startsWith('远城')?1320:cam?1800:detail?54:walk?225:[158,118,108,95,104,204,107,138,103,82,117,143][shot])&&(!cam||!detail)
   }
   uniforms.onFoot.value=+!!walk;uniforms.t.value=phase;uniforms.aerial.value=+!!cam
   const edge=Math.max(Math.min(47-pos.y,108-Math.abs(pos.x)),
     Math.min(pos.y-133,225-pos.y,66-Math.abs(pos.x)),
     Math.min(pos.y-336,472-pos.y,pos.x-32,248-pos.x))
   const water=walk?T.MathUtils.smoothstep(edge,0,10):Number(!cam&&[0,1,3,4,6,7,8,10,11].includes(shot))
   uniforms.useReflect.value=water
   if(water){
     reflect.copy(camera)
     const z=walk?(pos.y<50?.16:pos.y>335?.018+.017*T.MathUtils.smoothstep(pos.x,126,155):.018):shot<=1?.16:shot===6||shot===7||shot===8?.035:.018
     reflect.position.z=2*z-pos.z
     reflect.up.set(0,0,-1);reflect.lookAt(aim.x,aim.y,2*z-aim.z)
     reflect.projectionMatrix.elements[9]=camera.projectionMatrix.elements[9]
     reflect.updateMatrixWorld(true)
     uniforms.reflected.value.multiplyMatrices(reflect.projectionMatrix,reflect.matrixWorldInverse)
     uniforms.pass.value=1;uniforms.mirror.value=null
     renderer.setRenderTarget(target);renderer.render(scene,reflect);renderer.setRenderTarget(null)
     uniforms.pass.value=0;uniforms.mirror.value=target.texture
   }
   const info=compose(scene,camera)
   return {shot,...info,trees:used}
 }
 // Pick from the actual scene, stopping on the frontmost surface.
 const caster=new T.Raycaster(),ndc=new T.Vector2()
 function pick(u,v){
   ndc.set(u*2-1,1-v*2)
   caster.setFromCamera(ndc,camera);caster.far=148
   const hit=caster.intersectObjects(solid.filter(o=>o.mesh.visible&&caster.ray.intersectsBox(o.box)).map(o=>o.mesh),false)[0]
   if(!hit)return null
   const {x,y,z}=hit.point
   return {x,y,z,up:Math.abs(hit.face.normal.z),name:hit.object.name,distance:hit.distance}
 }
 return {draw,renderer,resize,route,camera,pick}
}

