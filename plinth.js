import * as T from './lib/three.module.js'

// Two fictional wayfinding exhibits. Heights are global Z in metres.
// Existing brick piers in mesh 86 are 2.940 x 2.910, with tops at 1.955.
export function plinths(scene) {
  const group = new T.Group()
  group.name = '校园导览陈设'
  const vertexShader = `
    varying vec3 vP,vN,vC;
    varying vec2 st;
    void main(){
      vP=(modelMatrix*vec4(position,1.)).xyz;
      vN=mat3(modelMatrix)*normal;
      vC=color;
      st=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
    }`
  // The live renderer supplies its own colour grade and renders without
  // Three lights. Keep specular highlights tied to the direction of view.
  const solid = new T.ShaderMaterial({
    vertexShader, side:T.DoubleSide, vertexColors:true,
    fragmentShader:`
      varying vec3 vP,vN,vC;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*438.543);}
      void main(){
        vec3 V=normalize(cameraPosition-vP),N=normalize(vN);
        N=dot(N,V)<0.?-N:N;
        vec3 R=reflect(-V,N);
        float rim=pow(1.-max(0.,dot(N,V)),3.);
        float lit=max(0.,dot(N,normalize(vec3(-.66,-.48,.74))));
        vec3 shade=mix(vec3(.40,.46,.60),vec3(.75,.78,.86),.5+.5*N.z);
        bool metal=vC.r>vC.b*1.35;
        float grain=hash(floor((vP.xy+vP.z*vec2(.31,.92))*218.))-.5;
        float dist=distance(cameraPosition,vP);
        vec3 c=vC*(shade+lit*vec3(.30,.23,.12));
        c*=1.+grain*(metal?.053:.13)*(1.-smoothstep(3.,16.,dist));
        float glint=pow(max(0.,dot(R,normalize(vec3(-.61,-.62,.49)))),17.);
        float edge=pow(1.-min(1.,abs(R.z-.21)),10.);
        if(metal)c+=vec3(1.,.78,.51)*(.20*glint+.095*edge+.13*rim);
        else c+=vec3(.06,.073,.095)*rim;
        if(vC.r>1.)c=vC;
        c=mix(c,vec3(.272,.33,.44),1.-exp(-pow(max(0.,dist-12.)*.00263,1.65)));
        gl_FragColor=vec4(c,1.);
      }`
  })

  function plaque(library) {
    const canvas=document.createElement('canvas')
    canvas.width=1536;canvas.height=540
    const c=canvas.getContext('2d')
    const lacquer=c.createLinearGradient(0,0,0,540)
    lacquer.addColorStop(0,'#334443');lacquer.addColorStop(.4,'#233535');lacquer.addColorStop(1,'#152528')
    c.fillStyle=lacquer;c.fillRect(0,0,1536,540)
    c.strokeStyle='#9f8159';c.lineWidth=4;c.strokeRect(16,16,1504,508)
    c.fillStyle='#b99a68';c.fillRect(407,94,3,350)
    c.strokeStyle='#eac389';c.lineWidth=10;c.lineJoin='round';c.lineCap='round'
    c.beginPath();c.arc(220,270,120,0,2*Math.PI);c.stroke()
    // The same icon on both faces stays unambiguous when seen from the north.
    c.beginPath()
    if(library){
      c.moveTo(220,232);c.quadraticCurveTo(190,207,147,215);c.lineTo(147,314)
      c.quadraticCurveTo(190,306,220,331);c.quadraticCurveTo(250,306,293,314)
      c.lineTo(293,215);c.quadraticCurveTo(250,207,220,232);c.lineTo(220,331)
      for(let i=0;i<3;i++){
        c.moveTo(165,240+i*20);c.lineTo(197,247+i*20)
        c.moveTo(243,247+i*20);c.lineTo(275,240+i*20)
      }
    }else{
      c.moveTo(147,332);c.lineTo(293,332)
      c.moveTo(154,332);c.lineTo(154,242);c.lineTo(191,242);c.lineTo(191,211)
      c.lineTo(249,211);c.lineTo(249,242);c.lineTo(286,242);c.lineTo(286,332)
      c.moveTo(206,332);c.lineTo(206,299);c.lineTo(234,299);c.lineTo(234,332)
      for(const x of [174,220,266]){c.moveTo(x,262);c.lineTo(x,278)}
    }
    c.stroke()
    const print=(text,x,y,font,colour,spacing)=>{
      c.font=font;c.fillStyle=colour
      for(const letter of text){c.fillText(letter,x,y);x+=c.measureText(letter).width+spacing}
    }
    const han='"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
    print('校园导览',496,123,'500 47px '+han,'#d6b787',12)
    print('CAMPUS GUIDE',812,121,'500 38px Arial,sans-serif','#c3ab89',6)
    print(library?'图书馆':'立德楼',484,338,'600 192px '+han,'#f8d698',42)
    print(library?'LIBRARY':'LIDE BUILDING',496,440,'500 60px Arial,sans-serif','#f0ca92',11)
    const map=new T.CanvasTexture(canvas)
    map.anisotropy=4
    return new T.ShaderMaterial({
      uniforms:{label:{value:map}},
      vertexShader:`varying vec2 st;varying float dist;
        void main(){st=uv;vec4 w=modelMatrix*vec4(position,1.);dist=distance(cameraPosition,w.xyz);
        gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`uniform sampler2D label;varying vec2 st;varying float dist;
        void main(){vec3 c=texture2D(label,st).rgb;
        c*=.89+.08*st.y;
        gl_FragColor=vec4(mix(c,vec3(.272,.33,.44),1.-exp(-pow(max(0.,dist-12.)*.00263,1.65))),1.);}`
    })
  }

  const brass=[.87,.59,.30],gold=[.99,.76,.44],bronze=[.55,.342,.197],aged=[.375,.244,.164]
  const graphite=[.177,.214,.242],dark=[.092,.124,.142],slate=[.405,.433,.484],cap=[.622,.595,.56]
  const led=[1.12,.818,.485]
  function install(x,y,library) {
    const stand=new T.Group()
    stand.name=library?'图书馆 · 翻页导览台':'立德楼 · 建筑缩景导览台'
    stand.position.set(x,y,0)
    group.add(stand)
    const xyz=[],rgb=[]
    function tri(a,b,c,col){
      xyz.push(...a,...b,...c);rgb.push(...col,...col,...col)
    }
    function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
    // Closed mitred courses. Widths are full dimensions.
    function tier(z,h,w,d,col,inset=0) {
      const ring=(r,s,t)=>[[-r,-s,t],[r,-s,t],[r,s,t],[-r,s,t]]
      const a=ring(w/2,d/2,z),b=ring(w/2-inset,d/2-inset,z+h)
      for(let j=0;j<4;j++){
        const k=(j+1)%4;quad(a[j],a[k],b[k],b[j],col)
      }
      quad(...b,col);quad(...a.reverse(),col)
    }
    function box(cx,cy,cz,w,d,h,col) {
      const lo=xyz.length
      tier(cz-h/2,h,w,d,col)
      for(let j=lo;j<xyz.length;j+=3){xyz[j]+=cx;xyz[j+1]+=cy}
    }
    function drum(z,h,r,col,top=r) {
      const at=(i,a,b)=>[a*Math.cos(i*Math.PI/32),a*Math.sin(i*Math.PI/32),b]
      for(let j=0;j<64;j++){
        const u=at(j,top,z+h),v=at(j+1,top,z+h)
        quad(at(j,r,z),at(j+1,r,z),v,u,col);tri([0,0,z+h],u,v,col)
      }
    }
    // Plinth toes are seated on the 580 mm high circular granite steps.
    tier(.578,.107,3.059,3.029,graphite)
    tier(.685,.055,3.059,3.029,slate,.027)
    tier(.74,.024,2.999,2.969,brass)
    tier(1.813,.036,2.996,2.966,bronze)
    tier(1.849,.031,2.969,2.939,dark)
    tier(1.88,.017,3.009,2.979,led)
    tier(1.897,.103,3.083,3.053,cap)
    tier(2,.029,3.083,3.053,slate,.026)
    tier(2.029,.028,2.89,2.86,graphite)
    tier(2.057,.012,2.82,2.79,brass)
    tier(2.069,.015,2.77,2.74,dark)
    // Book-matched flank panels with vertical bronze ribs.
    for(const s of [-1,1]){
      box(1.478*s,0,1.283,.022,2.89,1.058,graphite)
      for(let k=-10;k<=10;k++){
        box(s*1.498,k*.134,1.284,.019,.045,1.039,k%5?slate:bronze)
      }
    }
    const sign=plaque(library)
    for(const side of [-1,1]){
      box(0,side*1.464,1.29,2.70,.035,.981,aged)
      box(0,side*1.486,1.29,2.637,.016,.942,brass)
      const panel=new T.Mesh(new T.PlaneGeometry(2.59,.911),sign)
      panel.position.set(0,side*1.496,1.29)
      panel.rotation.order='ZXY';panel.rotation.x=Math.PI/2;panel.rotation.z=side<0?0:Math.PI
      panel.name=stand.name+(side<0?' · 南面':' · 北面')
      stand.add(panel)
      for(const dx of [-1.397,1.397])box(dx,side*1.462,1.29,.022,.021,1.035,bronze)
    }
    drum(2.084,.046,1.31,aged)
    drum(2.130,.028,1.31,brass,1.278)
    drum(2.158,.038,1.278,graphite,1.24)
    if(library){
      // Layered double-curvature folios around a sewn spine. A single raised leaf
      // curls across the open volume, keeping the silhouette readable at eye level.
      drum(2.196,.039,.68,bronze)
      box(0,0,2.295,.12,1.432,.13,aged)
      function leaf(side,h,lift,col,edge,cover=false){
        const width=cover?1.123:1.078, depth=cover?.741:.699, gauge=cover?.047:.011
        function pt(t,s,z=0){
          const f=(s+1)*.5
          const x=side*(.016+width*t*(1-lift*(.32+.22*f)))
          const y=depth*s
          const bend=.305*Math.sin(2.28*t)+.029*Math.sin(t*Math.PI)*s
          return [x,y,h+z+bend+lift*(.54+.17*f)*Math.pow(t,1.35)]
        }
        for(let j=0;j<40;j++){
          const u=j/40,v=(j+1)/40
          quad(pt(u,-1),pt(v,-1),pt(v,1),pt(u,1),col)
          quad(pt(u,-1,-gauge),pt(v,-1,-gauge),pt(v,1,-gauge),pt(u,1,-gauge),edge)
          for(const s of [-1,1])quad(pt(u,s,-gauge),pt(v,s,-gauge),pt(v,s),pt(u,s),edge)
        }
        quad(pt(1,-1),pt(1,1),pt(1,1,-gauge),pt(1,-1,-gauge),edge)
      }
      for(const side of [-1,1]){
        leaf(side,2.282,0,aged,bronze,true)
        for(let i=0;i<7;i++)leaf(side,2.299+.019*i,.01*i,brass,i%2?bronze:gold)
        leaf(side,2.443,side===1?.33:.15,gold,brass)
      }
      leaf(1,2.46,.92,brass,gold)
    }else{
      // Cast architectural relief of the five-storey hall facing the visitor.
      drum(2.196,.04,1.177,bronze,1.127)
      box(0,0,2.27,2.276,.759,.079,aged)
      for(const wing of [-1,1]){
        for(let i=0;i<5;i++)box(0,wing*(.398+i*.055),2.302-i*.012,.57,.063,.015,gold)
        box(.68*wing,0,2.552,.868,.49,.487,bronze)
        box(.68*wing,0,2.806,.914,.543,.039,gold)
        for(const face of [-1,1]){
          for(let k=0;k<7;k++)for(let j=0;j<5;j++){
            const x=wing*(.342+k*.112)
            box(x,.249*face,2.37+j*.092,.071,.014,.053,dark)
            box(x,.26*face,2.34+j*.092,.075,.016,.008,brass)
          }
          for(let j=0;j<8;j++)box(wing*(.284+j*.112),face*.261,2.55,.015,.022,.475,brass)
        }
      }
      box(0,0,2.627,.553,.629,.644,brass)
      box(0,0,2.95,.612,.695,.041,gold)
      for(const side of [-1,1]){
        box(0,side*.319,2.532,.397,.014,.403,aged)
        for(let j=0;j<5;j++)box(0,side*.34,2.354+j*.086,.412,.057,.014,gold)
        for(let i=-2;i<=2;i++)box(i*.098,side*.335,2.525,.013,.034,.40,brass)
        box(0,side*.318,2.835,.143,.015,.143,aged)
        for(const u of [-1,1])for(const v of [-1,1])box(u*.031,side*.332,2.835+v*.031,.047,.012,.047,gold)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.computeVertexNormals()
    const casting=new T.Mesh(g,solid)
    casting.name=stand.name+' · 石材与铸铜'
    stand.add(casting)
  }
  install(-3.98,94.79,false)
  install(147.56,406.92,true)
  scene.add(group)
  return group
}
