import * as T from './lib/three.module.js'
// The two smaller targets gather lens scatter. The original multisampled depth
// buffer supplies short-radius contact shading at the camera's current scale.
export function finish(r){
 const a=new T.WebGLRenderTarget(1,1,{samples:4,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const h=new T.WebGLRenderTarget(1,1,{depthBuffer:false}),v=h.clone()
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const scene=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2))
 scene.add(quad)
 const uniforms={source:{value:a.texture},h:{value:h.texture},v:{value:v.texture},depth:{value:a.depthTexture},clip:{value:new T.Vector2()},px:{value:new T.Vector2()}}
 function material(body){return new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,
 vertexShader:'varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:'varying vec2 tc;uniform sampler2D source,h,v,depth;uniform vec2 clip,px;'+body})}
 const bright=material(`
 void main(){
    vec3 c=vec3(0.);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec3 s=texture2D(source,tc+1.33*px*vec2(float(i),float(j))).rgb;
      c+=s*smoothstep(.61,.98,max(max(s.r,s.g),s.b));
    }
    gl_FragColor=vec4(c/9.,1.);
 }`)
 const soften=material(`
 void main(){
   vec3 c=texture2D(h,tc).rgb*.12;
   for(int j=0;j<16;j++){
     float angle=float(j)*2.4;
     c+=.055*texture2D(h,tc+vec2(cos(angle),sin(angle))*px*4.*sqrt(float(j)+.5)).rgb;
   }
   gl_FragColor=vec4(c,1.);
 }`)
 const lens=material(`
 float Z(vec2 q){
   float s=texture2D(depth,q).x;
   return clip.x*clip.y/(clip.y-s*(clip.y-clip.x));
 }
 void main(){
   vec3 center=texture2D(source,tc).rgb;
   float z=Z(tc),oc=0.;
   if(z<170.){
      float radius=clamp(.016*z,.078,.66);
      vec2 u=vec2(clamp(radius*1.7/z,.004,.024)*px.x/px.y,clamp(radius*1.7/z,.004,.024));
      for(int i=0;i<6;i++){
        float ang=float(i)*2.39996;
        vec2 delta=u*vec2(sin(ang),cos(ang))*(.13+.137*float(i));
        float x=(z-Z(tc+delta))/radius,y=(z-Z(tc-delta))/radius;
        oc+=clamp(1.8*(x+y)-.074,0.,1.)*(1.-smoothstep(.48,2.35,max(abs(x),abs(y))));
      }
   }
   vec3 glow=texture2D(v,tc).rgb*.185;
   glow+=.065*(texture2D(v,tc+vec2(22.,-15.)*px).rgb+texture2D(v,tc+vec2(-22.,15.)*px).rgb+texture2D(v,tc+vec2(15.,22.)*px).rgb+texture2D(v,tc+vec2(-15.,-22.)*px).rgb);
   vec2 q=tc-.5;
   vec3 c=center*(1.-.047*oc)+glow*vec3(1.,.88,.79);
   c*=1.066-.47*dot(q,q);
   c=1.057*c-vec3(.023,.019,.012);
   gl_FragColor=vec4(c,1.);
 }`)
 return function compose(world,view){
   const width=r.domElement.width,height=r.domElement.height
   if(a.width!==width||a.height!==height){
     a.setSize(width,height);h.setSize(Math.round(width/4),Math.round(height/4));v.setSize(h.width,h.height)
     uniforms.px.value.set(1/width,1/height)
   }
   uniforms.clip.value.set(view.near,view.far)
   r.setRenderTarget(a);r.render(world,view)
   const {triangles,calls}=r.info.render
   for(const [m,rt] of [[bright,h],[soften,v],[lens,null]]){
     r.setRenderTarget(rt);quad.material=m;r.render(scene,camera)
   }
   return {triangles,calls}
 }
}
