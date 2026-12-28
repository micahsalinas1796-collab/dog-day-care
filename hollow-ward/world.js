/* The building: map, textures, lights and collision. */
const T=THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),rnd=(a,b)=>a+Math.random()*(b-a),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const CELL=4,WALL_H=6,SWING_Y=3.9;
/* # wall  . floor  c crate  C tall locker block  T tank  D desk  P walkway you can go under or over
   B breaker  E exit  S survivor start  M monster start */
const WARD=[
'#####################',
'#S.S#B....T.#......B#',
'#...#..c....#.T..T..#',
'#S.S...CPPC.....c...#',
'#...#..c..c.#.T..T..#',
'##.###.####.###.##.##',
'#......#....#.......#',
'#.##.#.#.D..#.#.###.#',
'#..#.#...D....#...#.#',
'##.#.###.##.###.#.#.#',
'#....#........#.#...E',
'#.##.#.cPPPPc.#.###.#',
'#.#..#.P.TT.P...#...#',
'#.#.##.P.TT.P.#.#.#.#',
'#....#.cPPPPc.#...#.#',
'##.#.#........###.#.#',
'#..#.###.##.###...#.#',
'#.##..D...#...#.#...#',
'#.T.#.D.T.#.C...C.T.#',
'#B..#.....#.cPPPc.BM#',
'#####################'];
let MAP=WARD,CEIL=6;const ROWS=30,COLS=21,at=(c,r)=>MAP[r]?.[c]??'#',walk=(c,r)=>'.PBESM'.includes(at(c,r));
const cellOf=p=>[Math.round(p.x/CELL),Math.round(p.z/CELL)];
const cellsOf=ch=>{const o=[];MAP.forEach((row,r)=>[...row].forEach((k,c)=>k===ch&&o.push([c,r])));return o};
let seed=7;const sr=()=>(seed=(seed*16807)%2147483647)/2147483647; // same building for everyone

const gl=new T.WebGLRenderer({canvas:document.getElementById('c'),antialias:true,powerPreference:'high-performance'});
gl.outputEncoding=T.sRGBEncoding;gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.35;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(75,1,.05,220),rig=new T.Group();scene.add(rig);rig.add(cam);
scene.background=new T.Color(0x020303);scene.fog=new T.FogExp2(0x050807,.055);
const lin=c=>new T.Color(c).convertSRGBToLinear();

/* ---------- Textures drawn in code ---------- */
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t}
function grime(g,w,h,n,a=.12){for(let i=0;i<n;i++){const x=sr()*w,y=sr()*h,r=8+sr()*w*.22,q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,`rgba(${sr()<.3?'58,30,12':'8,10,6'},${a*(.5+sr())})`);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(0,0,w,h)}for(let i=0;i<w*8;i++){g.fillStyle=`rgba(${sr()<.5?0:200},${sr()<.5?0:200},160,${sr()*.09})`;g.fillRect(sr()*w,sr()*h,1+sr()*2,1+sr()*2)}}
function drips(g,w,y,n,c,len){for(let i=0;i<n;i++){const x=sr()*w,l=len*(.2+sr()),q=g.createLinearGradient(0,y,0,y+l);q.addColorStop(0,c);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(x,y,2+sr()*7,l)}}
/* Old-style settings in, physically based material out */
function std({specular,shininess=30,roughness,metalness=0,...o}){return new T.MeshStandardMaterial({roughness:roughness??clamp(1-shininess/125,.12,.95),metalness,envMapIntensity:.55,...o})}
/* Draws colour, height and roughness together, then works out the normal map from the height */
function pbr(w,h,draw,depth=2.2){const mk=c=>{const e=document.createElement('canvas');e.width=w;e.height=h;const g=e.getContext('2d');if(c){g.fillStyle=c;g.fillRect(0,0,w,h)}return g},A=mk(),H=mk('#808080'),Q=mk('#b0b0b0');draw(A,H,Q,w,h);
 const s=H.getImageData(0,0,w,h).data,n=H.createImageData(w,h),d=n.data;for(let y=0;y<h;y++){const u=(y?y-1:h-1)*w,v=(y<h-1?y+1:0)*w,r=y*w;for(let x=0;x<w;x++){const l=x?x-1:w-1,e=x<w-1?x+1:0,dx=(s[(r+l)*4]-s[(r+e)*4])/255*depth*2,dy=(s[(v+x)*4]-s[(u+x)*4])/255*depth*2,k=1/Math.sqrt(dx*dx+dy*dy+1),i=(r+x)*4;d[i]=(dx*k*.5+.5)*255;d[i+1]=(dy*k*.5+.5)*255;d[i+2]=(k*.5+.5)*255;d[i+3]=255}}H.putImageData(n,0,0);
 const tx=(g,srgb)=>{const t=new T.CanvasTexture(g.canvas);if(srgb)t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};return{map:tx(A,1),normalMap:tx(H),roughnessMap:tx(Q)}}
const speck=(g,w,h,n,a,lo=0,hi=255)=>{for(let i=0;i<n;i++){const v=lo+sr()*(hi-lo)|0;g.fillStyle=`rgba(${v},${v},${v},${sr()*a})`;g.fillRect(sr()*w,sr()*h,1+sr()*2.5,1+sr()*2.5)}};
const blobs=(g,w,h,n,c,r0,r1)=>{for(let i=0;i<n;i++){const x=sr()*w,y=sr()*h,r=r0+sr()*(r1-r0);for(const ox of [0,-w,w])for(const oy of [0,-h,h]){if(x+ox<-r||x+ox>w+r||y+oy<-r||y+oy>h+r)continue;const q=g.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,r);q.addColorStop(0,c);q.addColorStop(.7,c);q.addColorStop(1,c.replace(/[\d.]+\)$/,'0)'));g.fillStyle=q;g.beginPath();g.arc(x+ox,y+oy,r,0,7);g.fill()}}};
const cracks=(gs,w,h,n,l)=>{for(let i=0;i<n;i++){let x=sr()*w,y=sr()*h,a=sr()*7;const p=[[x,y]];for(let k=0;k<l;k++){a+=sr()*1.4-.7;p.push([x+=Math.cos(a)*w*.022,y+=Math.sin(a)*w*.022])}for(const [g,c,t] of gs){g.strokeStyle=c;g.lineWidth=t*(.6+sr());g.beginPath();p.forEach((q,k)=>k?g.lineTo(...q):g.moveTo(...q));g.stroke()}}};
const flakes=(g,H,w,y0,y1,n,c)=>{for(let i=0;i<n;i++){const x=sr()*w,y=y0+sr()*(y1-y0),r=8+sr()*sr()*70,m=9;const path=k=>{k.beginPath();for(let a=0;a<m;a++){const q=r*(.55+((a*7+i*13)%10)/14);k.lineTo(x+Math.cos(a/m*6.28)*q,y+Math.sin(a/m*6.28)*q*.8)}k.closePath()};path(g);g.fillStyle=c;g.fill();g.strokeStyle='rgba(20,18,12,.55)';g.lineWidth=2;g.stroke();path(H);H.fillStyle='#5c5c5c';H.fill();H.strokeStyle='#b8b8b8';H.lineWidth=3;H.stroke()}};
const wallSet=pbr(768,1152,(g,H,Q,w,h)=>{const b=645;g.fillStyle='#8b927f';g.fillRect(0,0,w,b);speck(H,w,b,16000,.16);blobs(g,w,b,26,'rgba(58,56,38,.09)',30,170);flakes(g,H,w,20,b-30,26,'#a59d88');cracks([[g,'rgba(18,16,10,.8)',1.6],[H,'#303030',3]],w,b*.95,6,16);
 const tw=96,th=63;g.fillStyle='#1c211c';g.fillRect(0,b,w,h-b);H.fillStyle='#383838';H.fillRect(0,b,w,h-b);Q.fillStyle='#d8d8d8';Q.fillRect(0,b,w,h-b);for(let y=b,r=0;y<h;y+=th,r++)for(let x=-(r%2)*48;x<w;x+=tw){if(sr()<.035)continue;const v=sr()*24;g.fillStyle=`rgb(${78+v|0},${100+v|0},${88+v|0})`;g.fillRect(x+3,y+3,tw-6,th-6);H.fillStyle='#707070';H.fillRect(x+3,y+3,tw-6,th-6);H.fillStyle=`rgb(${168+v|0},${168+v|0},${168+v|0})`;H.fillRect(x+7,y+7,tw-14,th-14);Q.fillStyle=`rgb(60,${48+sr()*46|0},60)`;Q.fillRect(x+3,y+3,tw-6,th-6)}
 cracks([[g,'rgba(10,12,8,.85)',1.4],[H,'#404040',3]],w,h,5,12);g.fillStyle='#262d27';g.fillRect(0,b-14,w,22);H.fillStyle='#d8d8d8';H.fillRect(0,b-12,w,18);drips(g,w,0,20,'rgba(34,24,8,.6)',620);drips(g,w,b,20,'rgba(10,12,6,.6)',430);drips(Q,w,0,16,'rgba(40,40,40,.7)',700);blobs(g,w,h,20,'rgba(10,10,6,.13)',40,190);const q=g.createLinearGradient(0,h-190,0,h);q.addColorStop(0,'rgba(0,0,0,0)');q.addColorStop(1,'rgba(6,7,3,.75)');g.fillStyle=q;g.fillRect(0,h-190,w,190)},2.6);
const floorSet=pbr(1024,1024,(g,H,Q,w,h)=>{g.fillStyle='#14160f';g.fillRect(0,0,w,h);H.fillStyle='#404040';H.fillRect(0,0,w,h);const t=170.67;for(let y=0;y<6;y++)for(let x=0;x<6;x++){const v=((x+y)%2?66:84)+sr()*14|0;g.fillStyle=`rgb(${v},${v+3},${v-7})`;g.fillRect(x*t+2,y*t+2,t-4,t-4);const k=140+sr()*26|0;H.fillStyle=`rgb(${k},${k},${k})`;H.fillRect(x*t+3,y*t+3,t-6,t-6)}Q.fillStyle='#8c8c8c';Q.fillRect(0,0,w,h);speck(g,w,h,24000,.13);speck(H,w,h,9000,.1);speck(Q,w,h,9000,.25);
 cracks([[g,'rgba(8,8,5,.9)',1.7],[H,'#282828',3.4]],w,h,12,15);for(let i=0;i<26;i++){g.strokeStyle=`rgba(20,20,14,${.1+sr()*.25})`;g.lineWidth=1+sr()*4;g.beginPath();const x=sr()*w,y=sr()*h;g.moveTo(x,y);g.quadraticCurveTo(x+sr()*200-100,y+sr()*200-100,x+sr()*380-190,y+sr()*380-190);g.stroke()}blobs(g,w,h,24,'rgba(16,14,7,.2)',40,200);
 for(let i=0;i<5;i++){const x=sr()*w,y=sr()*h,r=60+sr()*90;for(let k=0;k<7;k++){const a=k*.9,X=x+Math.cos(a)*r*.6,Y=y+Math.sin(a)*r*.45,z=r*(.4+sr()*.4);for(const [c,f] of [[g,'rgba(8,10,9,.5)'],[Q,'#0c0c0c'],[H,'#8a8a8a']]){c.fillStyle=f;c.beginPath();c.ellipse(X,Y,z,z*.75,a,0,7);c.fill()}}}},2.4);
const ceilSet=pbr(512,512,(g,H,Q,w,h)=>{g.fillStyle='#55574c';g.fillRect(0,0,w,h);speck(H,w,h,16000,.55,20,120);speck(g,w,h,9000,.25,0,90);for(let i=0;i<=2;i++)for(const v of [0,1]){for(const [c,f] of [[g,'#24261f'],[H,'#e8e8e8']]){c.fillStyle=f;v?c.fillRect(i*256-6,0,12,h):c.fillRect(0,i*256-6,w,12)}}for(let i=0;i<5;i++)blobs(g,w,h,1,'rgba(64,38,10,.42)',40,110);blobs(g,w,h,12,'rgba(6,6,4,.2)',30,120)},2);
const metalSet=pbr(512,512,(g,H,Q,w,h)=>{g.fillStyle='#878b84';g.fillRect(0,0,w,h);Q.fillStyle='#6a6a6a';Q.fillRect(0,0,w,h);for(let i=0;i<900;i++){const v=sr()<.5?0:255;for(const [c,a] of [[g,.08],[H,.12],[Q,.2]]){c.strokeStyle=`rgba(${v},${v},${v},${sr()*a})`;c.lineWidth=.5+sr();c.beginPath();const y=sr()*h,x=sr()*w,l=sr()*180;c.moveTo(x,y);c.lineTo(x+l,y+sr()*8-4);c.stroke()}}
 for(let i=0;i<16;i++){const x=sr()*w,y=sr()*h,r=8+sr()*46;for(let k=0;k<26;k++){const a=sr()*7,q=sr()*r,X=x+Math.cos(a)*q,Y=y+Math.sin(a)*q,z=2+sr()*r*.26;g.fillStyle=`rgba(${84+sr()*50|0},${36+sr()*22|0},${10+sr()*10|0},.5)`;Q.fillStyle='rgba(240,240,240,.6)';H.fillStyle=sr()<.5?'rgba(210,210,210,.4)':'rgba(50,50,50,.4)';for(const c of [g,Q,H]){c.beginPath();c.arc(X,Y,z,0,7);c.fill()}}}drips(g,w,0,18,'rgba(92,40,10,.55)',380);blobs(g,w,h,10,'rgba(8,8,5,.2)',30,110)},1.8);
const skinSet=pbr(512,512,(g,H,Q,w,h)=>{g.fillStyle='#d8d0c8';g.fillRect(0,0,w,h);Q.fillStyle='#7c7c7c';Q.fillRect(0,0,w,h);blobs(g,w,h,44,'rgba(120,56,60,.1)',18,90);blobs(g,w,h,30,'rgba(56,66,84,.12)',14,70);speck(H,w,h,26000,.32,20,230);speck(g,w,h,7000,.16,40,120);blobs(Q,w,h,30,'rgba(40,40,40,.25)',14,70);
 for(let i=0;i<34;i++){let x=sr()*w,y=sr()*h,a=sr()*7;for(const c of [g,H])c.beginPath(),c.moveTo(x,y);for(let k=0;k<16;k++){a+=sr()*1.1-.55;x+=Math.cos(a)*11;y+=Math.sin(a)*11;g.lineTo(x,y);H.lineTo(x,y)}g.strokeStyle=`rgba(${70+sr()*30|0},40,${66+sr()*40|0},.24)`;g.lineWidth=1+sr()*2.2;g.stroke();H.strokeStyle='rgba(205,205,205,.5)';H.lineWidth=2+sr()*2;H.stroke()}},1.5);
const clothSet=pbr(512,512,(g,H,Q,w,h)=>{g.fillStyle='#e6e2da';g.fillRect(0,0,w,h);Q.fillStyle='#cfcfcf';Q.fillRect(0,0,w,h);for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){const v=(x+y)/4%2?165:95;H.fillStyle=`rgb(${v},${v},${v})`;H.fillRect(x,y,3,3)}speck(g,w,h,12000,.12,0,120);blobs(g,w,h,24,'rgba(44,34,20,.2)',20,100);drips(g,w,0,9,'rgba(30,20,10,.35)',300);for(let i=0;i<9;i++){const x=sr()*w,y=sr()*h;for(let k=0;k<12;k++){g.fillStyle=`rgba(70,10,8,${sr()*.35})`;g.beginPath();g.arc(x+sr()*60-30,y+sr()*60-30,1+sr()*6,0,7);g.fill()}}},1);
const wallTex=wallSet.map,floorTex=floorSet.map,ceilTex=ceilSet.map,metalTex=metalSet.map,skinTex=clothSet.map;
const paperSet=pbr(512,768,(g,H,Q,w,h)=>{speck(H,w,h,9000,.15);g.fillStyle='#b9a35c';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=32){g.fillStyle=x%64?'rgba(120,96,40,.4)':'rgba(214,194,128,.35)';g.fillRect(x,0,15,h)}for(let y=20;y<h;y+=64)for(let x=16;x<w;x+=64){g.strokeStyle='rgba(84,62,22,.5)';g.lineWidth=2;g.beginPath();g.arc(x,y,9,0,5);g.stroke()}grime(g,w,h,30,.3);drips(g,w,0,22,'rgba(66,42,10,.6)',520);g.fillStyle='#4e3a1a';g.fillRect(0,h-56,w,56);g.fillStyle='rgba(0,0,0,.5)';g.fillRect(0,h-60,w,5);flakes(g,H,w,30,h-90,12,'#8b7a52');H.fillStyle='#dcdcdc';H.fillRect(0,h-56,w,50);cracks([[g,'rgba(40,26,8,.8)',1.5],[H,'#383838',3]],w,h,4,14)},2);const paperTex=paperSet.map;
const woodSet=pbr(256,256,(g,H,Q,w,h)=>{Q.fillStyle='#c8c8c8';Q.fillRect(0,0,w,h);for(let y=0;y<h;y+=43){H.fillStyle='#2a2a2a';H.fillRect(0,y+40,w,4);for(let i=0;i<26;i++){H.strokeStyle=`rgba(${sr()<.5?40:200},128,128,.35)`;H.lineWidth=1+sr();const q=y+sr()*38;H.beginPath();H.moveTo(0,q);H.lineTo(w,q+sr()*4-2);H.stroke()}}for(let y=0;y<h;y+=43){const v=sr()*26|0;g.fillStyle=`rgb(${106+v},${76+v},${44+v*.7|0})`;g.fillRect(0,y,w,42);g.fillStyle='#160d05';g.fillRect(0,y+40,w,4);for(let i=0;i<16;i++){g.strokeStyle=`rgba(40,24,8,${sr()*.45})`;g.lineWidth=.6+sr()*1.6;const q=y+sr()*38;g.beginPath();g.moveTo(0,q);g.bezierCurveTo(80,q+sr()*8-4,170,q+sr()*8-4,w,q);g.stroke()}for(const x of [12,w-12]){g.fillStyle='#1a1a1a';g.beginPath();g.arc(x,y+20,3.4,0,7);g.fill()}}grime(g,w,h,16,.35)},1.8);const woodTex=woodSet.map;
const stencilTex=canvasTex(256,256,g=>{g.strokeStyle=g.fillStyle='rgba(190,40,24,.82)';g.lineWidth=11;g.beginPath();g.arc(128,96,66,0,7);g.stroke();for(let i=0;i<3;i++){g.beginPath();g.ellipse(128+Math.cos(i*2.09-1.57)*34,96+Math.sin(i*2.09-1.57)*34,11,22,i*2.09,0,7);g.fill()}g.font='bold 42px monospace';g.textAlign='center';g.fillText('WARD 9',128,222);g.globalCompositeOperation='destination-out';for(let i=0;i<260;i++){g.globalAlpha=sr();g.fillRect(sr()*256,sr()*256,1+sr()*8,1+sr()*3)}});
const tvC=document.createElement('canvas');tvC.width=64;tvC.height=48;const tvTex=new T.CanvasTexture(tvC);tvTex.magFilter=T.NearestFilter;tvTex.encoding=T.sRGBEncoding;
function drawTv(t){const g=tvC.getContext('2d'),im=g.createImageData(64,48),face=Math.sin(t*.37)+Math.sin(t*.91)>1.5;for(let i=0;i<im.data.length;i+=4){const x=i/4%64,y=i/256|0;let v=Math.random()*120;if(face){const e=Math.min(Math.hypot(x-22,y-19),Math.hypot(x-42,y-19));v=Math.hypot((x-32)*1.1,y-24)<21?150+v*.5:v*.35;if(e<5)v=e<1.4?255:0;if(y>31&&y<38&&Math.abs(x-32)<11)v=x%4<2?210:0}if((y+t*20|0)%16===0)v*=.4;im.data[i]=v*.8;im.data[i+1]=v;im.data[i+2]=v*.92;im.data[i+3]=255}g.putImageData(im,0,0);tvTex.needsUpdate=true}
const VOIDM=new T.MeshBasicMaterial({color:0});
const M={
 wood:std({...woodSet,roughness:1}),
 stencil:std({map:stencilTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),
 tv:new T.MeshBasicMaterial({map:tvTex}),
 sheet:std({...clothSet,color:lin('#c9c6b4'),roughness:1}),
 locker:std({...metalSet,color:lin('#7f9f96'),roughness:1,metalness:.35}),
 water:std({color:lin('#0e3340'),transparent:true,opacity:.62,specular:0xbfe9ff,shininess:140,depthWrite:false}),
 wall:std({...wallSet,roughness:1}),
 floor:std({...floorSet,roughness:1,envMapIntensity:1.1}),
 ceil:std({...ceilSet,roughness:1}),
 metal:std({...metalSet,color:lin('#b9bcb4'),roughness:1,metalness:.55,envMapIntensity:.9}),
 dark:std({color:lin('#23251f'),specular:0x444444,shininess:30}),
 glass:std({color:lin('#4d9b72'),emissive:lin('#143d28'),transparent:true,opacity:.36,specular:0xffffff,shininess:90,depthWrite:false}),
 flesh:std({...skinSet,color:lin('#8a5a50'),roughness:.6}),
 lampOn:new T.MeshBasicMaterial({color:lin('#dcf5d2').multiplyScalar(2.6),fog:false}),lampOff:std({color:lin('#30342d')})};

/* ---------- Joins many small shapes into one per material, which keeps phones fast ---------- */
const G3={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(1,1,1,12),ball:new T.SphereGeometry(1,16,12),cone:new T.ConeGeometry(1,1,6)};
class Batch{constructor(){this.m=new Map()}
 add(mat,geo,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){const m=new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),V(sx,sy,sz));(this.m.get(mat)||this.m.set(mat,[]).get(mat)).push([geo,m]);return this}
 build(parent,shadow=true){for(const [mat,l] of this.m){const o=new T.Mesh(Batch.merge(l),mat);o.castShadow=o.receiveShadow=shadow;parent.add(o)}return parent}
 static merge(l){const P=[],N=[],U=[],nm=new T.Matrix3(),v=V();for(const [g0,m] of l){const g=g0.index?g0.toNonIndexed():g0,p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;nm.getNormalMatrix(m);
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m);P.push(v.x,v.y,v.z);v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();N.push(v.x,v.y,v.z);U.push(u?u.getX(i):0,u?u.getY(i):0)}}
  const o=new T.BufferGeometry();for(const [k,a,s] of [['position',P,3],['normal',N,3],['uv',U,2]])o.setAttribute(k,new T.Float32BufferAttribute(a,s));return o}}

const plane=new T.PlaneGeometry(1,1);
/* a crate with a real frame, planks or panels, brackets and a stencil */
function crate(b,x,y,z,w,h,wood){const m=wood?M.wood:M.metal,e=w/2-.09,t=.18;b.add(m,G3.box,x,y+h/2,z,w-.16,h-.1,w-.16);for(const i of [-1,1])for(const j of [-1,1]){b.add(m,G3.box,x+i*e,y+h/2,z+j*e,t,h,t);for(const q of [.08,h-.08])b.add(M.dark,G3.box,x+i*(e+.012),y+q,z+j*(e+.012),t+.05,.15,t+.05)}
 for(const i of [-1,1]){for(const q of [.09,h-.09]){b.add(m,G3.box,x,y+q,z+i*e,w-.3,t*.9,t*.9);b.add(m,G3.box,x+i*e,y+q,z,t*.9,t*.9,w-.3)}
  if(wood){b.add(m,G3.box,x,y+h/2,z+i*(e-.01),Math.hypot(w,h)*.8,.16,.1,0,0,Math.atan2(h,w)*i);b.add(m,G3.box,x+i*(e-.01),y+h/2,z,.1,.16,Math.hypot(w,h)*.8,-Math.atan2(h,w)*i,0,0)}else{b.add(M.dark,G3.box,x+i*.5,y+h/2,z,.1,h+.03,w+.03);b.add(M.dark,G3.box,x,y+h*.62,z+i*(w/2-.02),.4,.07,.1)}
  b.add(M.stencil,plane,x+(wood?0:0),y+h/2,z+i*(w/2+(wood?.012:.032)),.72,.72,1,0,i<0?Math.PI:0,0)}}
function tv(b,x,y,z,yaw){const o=new T.Mesh(plane,M.tv);b.add(M.dark,G3.box,x,y,z,.85,.7,.6,0,yaw,0);o.scale.set(.68,.52,1);o.position.set(x+Math.sin(yaw)*.31,y,z+Math.cos(yaw)*.31);o.rotation.y=yaw;world.add(o);tvs.push(o)}
/* ---------- Build ---------- */
const swings=[],pipes=[],solids=[],grid=new Map(),lamps=[],breakers=[];
function solid(x,z,w,d,y0,y1,full){const s={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0,y1,full};solids.push(s);const k=Math.round(x/CELL)+','+Math.round(z/CELL);(grid.get(k)||grid.set(k,[]).get(k)).push(s);return s}
const beamG=new T.CylinderGeometry(.55,2.3,5.4,20,1,true),beamM=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{c:{value:new T.Color(0x9fd0b0)}},vertexShader:'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);v=m.xyz;gl_Position=projectionMatrix*m;}',fragmentShader:'uniform vec3 c;varying vec2 u;varying vec3 n,v;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),2.5);gl_FragColor=vec4(c,pow(u.y,1.7)*f*.13*smoothstep(1.,4.,-v.z)*exp(v.z*.05));}'});
const world=new T.Group();scene.add(world);const lockers=[],tvs=[],fileSpots=[],itemSpots=[];
let exitDoor,exitSolid,exitLight,theme=THEMES[0],mapSeed=-1,mapTheme=-1,mapLob=false;
function buildMap(s,th,lob=false){if(s===mapSeed&&th===mapTheme&&lob===mapLob)return;mapLob=lob;mapSeed=s;mapTheme=th;theme=THEMES[th];MAP=theme.out?YARD:s?genMap(s):WARD;if(lob)MAP=withLobby(MAP);CEIL=theme.out?60:WALL_H;seed=7+s%99991;
world.traverse(o=>{o.geometry?.dispose();if(o.material?.userData?.tmp){o.material.map?.dispose();o.material.dispose()}});world.clear();
for(const l of [solids,swings,pipes,lamps,breakers,lockers,tvs,fileSpots,itemSpots])l.length=0;grid.clear();
Object.assign(M.wall,theme.paper?paperSet:wallSet);M.wall.color.copy(lin(theme.wc));M.floor.color.copy(lin(theme.fc));M.ceil.color.copy(lin(theme.cc));scene.fog.color.set(theme.fog);scene.fog.density=theme.d;scene.background.set(theme.fog);for(const p of pool)p.color.set(theme.lamp);beamM.uniforms.c.value.set(theme.lamp);
if(theme.water){const w=new T.Mesh(plane,M.water);w.rotation.x=-Math.PI/2;w.scale.set(84,84,1);w.position.set(40,.16,40);world.add(w)}
for(const l of [zips,bouncers,lanterns,rings])l.length=0;yardLeave();if(theme.out){moon.visible=true;buildYard();return}
const b=new Batch();
MAP.forEach((row,r)=>[...row].forEach((k,c)=>{const x=c*CELL,z=r*CELL;
 if(k==='#'){solid(x,z,CELL,CELL,0,WALL_H,true);if([[1,0],[-1,0],[0,1],[0,-1]].some(([i,j])=>at(c+i,r+j)!=='#'&&MAP[r+j])){b.add(M.wall,G3.box,x,WALL_H/2,z,CELL,WALL_H,CELL);for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]])if(MAP[r+j]&&at(c+i,r+j)!=='#'&&c+i>=0&&c+i<COLS){const X=x+i*2.02,Z=z+j*2.02,L=(a,q)=>a?.06:q;b.add(M.dark,G3.box,X,.11,Z,L(i,CELL+.1),.22,L(j,CELL+.1)).add(M.dark,G3.box,X,5.9,Z,L(i,CELL+.1),.2,L(j,CELL+.1));if(sr()<.13)b.add(M.metal,G3.box,x+i*2.03,4.7,z+j*2.03,L(i,1.1),.6,L(j,1.1)).add(M.dark,G3.box,x+i*2.05,4.7,z+j*2.05,L(i,.9),.42,L(j,.9));if(sr()<.16){const o=sr()*2-1;b.add(M.metal,G3.cyl,x+i*2.09+(i?0:o),3,z+j*2.09+(j?0:o),.055,6,.055).add(M.dark,G3.cyl,x+i*2.09+(i?0:o),1.9,z+j*2.09+(j?0:o),.075,.1,.075).add(M.dark,G3.cyl,x+i*2.09+(i?0:o),4.1,z+j*2.09+(j?0:o),.075,.1,.075)}}}return}
 b.add(M.floor,G3.box,x,-.1,z,CELL,.2,CELL);b.add(M.ceil,G3.box,x,WALL_H+.1,z,CELL,.2,CELL);
 if(k==='c'){solid(x,z,2.8,2.8,0,1.6);crate(b,x,0,z,2.8,1.6,sr()<.55)}
 if(k==='C'){solid(x,z,3,3,0,3);crate(b,x,0,z,3,1.5,false);crate(b,x,1.5,z,2.96,1.5,sr()<.5)}
 if(k==='D'){solid(x,z,1.6,3.4,0,1);const v=sr();
  if(v<.5){ // a hospital bed, with someone still under the sheet
   b.add(M.dark,G3.box,x,.5,z,1.25,.08,3.2).add(M.sheet,G3.box,x,.68,z,1.2,.26,3.1);for(const i of [-1,1])for(const j of [-1,1])b.add(M.dark,G3.cyl,x+i*.55,.27,z+j*1.4,.035,.5,.035).add(M.dark,G3.ball,x+i*.55,.07,z+j*1.4,.08,.08,.05);b.add(M.metal,G3.cyl,x,.95,z-1.55,.03,1.2,.03,0,0,Math.PI/2);
   if(sr()<.7)b.add(M.sheet,G3.ball,x,.92,z+.1,.34,.26,.95).add(M.sheet,G3.ball,x,.98,z-1.05,.2,.24,.24).add(M.sheet,G3.ball,x+.12,.98,z+1.05,.08,.2,.1).add(M.sheet,G3.ball,x-.12,.98,z+1.05,.08,.2,.1);
   b.add(M.dark,G3.cyl,x+.95,1.1,z-1.2,.025,2.2,.025).add(M.glass,G3.box,x+.95,2.05,z-1.05,.22,.36,.08)}
  else{b.add(M.metal,G3.box,x,.94,z,1.6,.12,3.4);for(const i of [-1,1])b.add(M.dark,G3.box,x,.45,z+i*1.4,1.4,.9,.3);tv(b,x,1.35,z+.6,sr()*6);b.add(M.sheet,G3.box,x+.3,1.02,z-.7,.4,.02,.55,0,.4,0).add(M.sheet,G3.box,x-.2,1.03,z-.4,.4,.02,.55,0,-.3,0)}}
 if(k==='P'){solid(x,z,CELL,CELL,2.7,3);b.add(M.metal,G3.box,x,2.85,z,CELL,.3,CELL);b.add(M.dark,G3.cyl,x+1.8,1.35,z+1.8,.07,2.7,.07)}
 if(k==='T'){solid(x,z,2.2,2.2,0,WALL_H,true);b.add(M.dark,G3.cyl,x,.4,z,1.25,.8,1.25).add(M.dark,G3.cyl,x,5.2,z,1.25,1.6,1.25).add(M.glass,G3.cyl,x,2.6,z,1.05,3.7,1.05);
  // something that used to be a patient
  const q=sr()*6;b.add(M.flesh,G3.ball,x,3.2,z,.3,.42,.32).add(M.flesh,G3.ball,x,2.4,z,.34,.6,.26);for(let i=0;i<7;i++)b.add(M.flesh,G3.cyl,x+Math.cos(q+i)*.4,1.8+sr()*.8,z+Math.sin(q+i)*.4,.04,1.3,.04,sr()-.5,0,sr()-.5)}
 if((c*3+r*5)%4===0&&k!=='T'&&k!=='t'){const o=new T.Mesh(new T.BoxGeometry(1.7,.1,.4),M.lampOn);o.position.set(x,k==='P'?5.9:5.92,z);world.add(o);b.add(M.dark,G3.box,x,5.99,z,1.95,.1,.62);const cone=new T.Mesh(beamG,beamM);cone.position.set(0,-2.75,0);o.add(cone);lamps.push({o,cone,p:V(x,5.5,z),k:sr()*100,bad:sr()<.45,on:true})}
 if(sr()<.4&&k!=='T'&&k!=='t'){const d=sr()<.5;b.add(M.dark,G3.cyl,x+(d?0:1.2),5.6,z+(d?1.2:0),.11,CELL,.11,d?0:Math.PI/2,0,d?Math.PI/2:0)}
 if(k==='.'&&sr()<.05){const h=.9+sr()*.8,o=x+(sr()-.5)*2,q=z+(sr()-.5)*2;b.add(M.dark,G3.cyl,o,WALL_H-h/2,q,.025,h,.025).add(M.sheet,G3.ball,o,WALL_H-h-.75,q,.3,.85,.28).add(M.dark,G3.cyl,o,WALL_H-h-.35,q,.24,.07,.22).add(M.dark,G3.cyl,o,WALL_H-h-1,q,.27,.07,.25)}
 if(sr()<.22)for(let i=0;i<3;i++){const h=.5+sr()*1.4;b.add(M.dark,G3.cyl,x+sr()*2-1,WALL_H-h/2,z+sr()*2-1,.025,h,.025,sr()*.2,0,sr()*.2)}
}));
if(lob)buildLobby(b);b.build(world);
// breakers sit on the nearest wall
for(const [c,r] of cellsOf('B')){const [i,j]=[[-1,0],[1,0],[0,-1],[0,1]].find(([i,j])=>at(c+i,r+j)==='#'),x=(c+i*.47)*CELL,z=(r+j*.47)*CELL,g=new T.Group();
 new Batch().add(M.metal,G3.box,0,0,0,1,1.5,.25).add(M.dark,G3.box,0,.05,.14,.75,1.1,.06).build(g);
 const bulb=new T.Mesh(G3.ball,new T.MeshBasicMaterial({color:0xff1808,fog:false}));bulb.position.set(0,.95,.1);bulb.scale.setScalar(.11);g.add(bulb);
 const lever=new T.Mesh(G3.box,std({color:lin('#c22a18')}));lever.scale.set(.12,.6,.12);lever.position.set(0,.2,.25);g.add(lever);
 g.position.set(x,1.4,z);g.rotation.y=Math.atan2(-i,-j);world.add(g);breakers.push({p:V(x,1,z),bulb,lever,g})}
breakers.base=[...breakers];
// exit
{const [c,r]=cellsOf('E')[0],x=c*CELL-1.8,z=r*CELL;exitSolid=solid(x,z,.5,CELL,0,WALL_H,true);solid(c*CELL+2.2,z,.4,CELL,0,WALL_H,true);
 exitDoor=new T.Group();new Batch().add(M.metal,G3.box,0,1.6,0,.4,3.2,4).add(M.wall,G3.box,0,4.6,0,.5,2.8,4).add(M.dark,G3.box,-.25,1.5,0,.1,.25,3).build(exitDoor);exitDoor.position.set(x,0,z);world.add(exitDoor);
 exitLight=new T.Mesh(G3.box,new T.MeshBasicMaterial({color:0x5a0a05,fog:false}));exitLight.scale.set(.15,.35,1.6);exitLight.position.set(x-.35,3.7,z);world.add(exitLight)}
// parkour: low pipes to slide under or jump over, and ceiling bars to swing from
{const p=new Batch(),rust=std({map:metalTex,color:lin('#d08a3a'),specular:0x666666,shininess:40});let n=0;
MAP.forEach((row,r)=>[...row].forEach((k,c)=>{if(k!=='.')return;const ns=at(c,r-1)==='#'&&at(c,r+1)==='#',ew=at(c-1,r)==='#'&&at(c+1,r)==='#',x=c*CELL,z=r*CELL;
 if(ns!==ew&&++n%5===2){const s=solid(x,z,ns?.4:CELL,ns?CELL:.4,.8,1.45);s.bar=true;pipes.push(V(x,1,z));for(const y of [.98,1.28])p.add(M.metal,G3.cyl,x,y,z,.15,CELL,.15,ns?Math.PI/2:0,0,ns?0:Math.PI/2);return}
 if((c+r)%2===0&&(ns!==ew||!ns)){const alongZ=ns||!ew&&r%2===0;swings.push({x,z,alongZ});p.add(rust,G3.cyl,x,SWING_Y,z,.07,3.4,.07,alongZ?Math.PI/2:0,0,alongZ?0:Math.PI/2);for(const s of [-1.5,1.5])p.add(M.dark,G3.cyl,x+(alongZ?0:s),(WALL_H+SWING_Y)/2,z+(alongZ?s:0),.035,WALL_H-SWING_Y,.035)}}));p.build(world)}
// lockers to hide in, screens, and places where items and case files can be
{const free=[],q=new Batch(),pipe=(c,r)=>pipes.some(p=>p.x===c*CELL&&p.z===r*CELL);MAP.forEach((row,r)=>[...row].forEach((k,c)=>{if(k==='.'&&!pipe(c,r))free.push([c,r])}));for(let i=free.length-1;i>0;i--){const j=sr()*(i+1)|0;[free[i],free[j]]=[free[j],free[i]]}
 const side=(c,r)=>[[-1,0],[1,0],[0,-1],[0,1]].find(([i,j])=>at(c+i,r+j)==='#');
 for(const [c,r] of free){const w=side(c,r);if(w&&lockers.length<9&&!lockers.some(l=>Math.abs(l.c-c)+Math.abs(l.r-r)<4)){const x=(c+w[0]*.4)*CELL,z=(r+w[1]*.4)*CELL,yaw=Math.atan2(w[0],w[1]);lockers.push({c,r,p:V(x,RAD,z),yaw});const g=new T.Group();
   const l=new Batch();l.add(M.locker,G3.box,0,1.15,-.35,1.1,2.3,.06).add(M.locker,G3.box,-.53,1.15,0,.05,2.3,.75).add(M.locker,G3.box,.53,1.15,0,.05,2.3,.75).add(M.locker,G3.box,0,2.3,0,1.1,.06,.75).add(M.locker,G3.box,0,1.15,.36,1.04,2.24,.05);for(let i=0;i<5;i++)l.add(VOIDM,G3.box,0,1.45+i*.11,.39,.6,.035,.01);l.add(M.dark,G3.box,.4,1.1,.41,.05,.25,.05);l.build(g);g.position.set(x,0,z);g.rotation.y=Math.atan2(-w[0],-w[1]);world.add(g)}
  else if(w&&tvs.length<7&&sr()<.12){const x=(c+w[0]*.42)*CELL,z=(r+w[1]*.42)*CELL;tv(q,x,3.6,z,Math.atan2(-w[0],-w[1]));q.add(M.dark,G3.box,x,3.95,z,.08,.5,.08)}
  else if(fileSpots.length<2)fileSpots.push(V(c*CELL,.5,r*CELL));else if(itemSpots.length<14)itemSpots.push(V(c*CELL,.5,r*CELL))}q.build(world)}
// blood, and things people wrote
const blood=canvasTex(256,256,(g,w)=>{for(let i=0;i<60;i++){g.fillStyle=`rgba(${50+sr()*50|0},2,4,${.4+sr()*.5})`;const a=sr()*7,d=sr()*sr()*110;g.beginPath();g.ellipse(128+Math.cos(a)*d,128+Math.sin(a)*d,3+sr()*24,3+sr()*16,sr()*3,0,7);g.fill()}});
const bm=std({map:blood,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,shininess:90,specular:0x551111});bm.userData.tmp=1;
const bb=new Batch(),floors=[];MAP.forEach((row,r)=>[...row].forEach((k,c)=>'.P'.includes(k)&&floors.push([c,r])));
for(let i=0;i<34;i++){const [c,r]=floors[sr()*floors.length|0],s=1.5+sr()*2.4;bb.add(bm,plane,c*CELL+sr()-.5,.012+i*.0004,r*CELL+sr()-.5,s,s*(.6+sr()),1,-Math.PI/2,0,sr()*6)}
bb.build(world,false);
const notes=mapSeed?['IT WEARS THEM','COUNT THE ARMS','WE HEARD KNOCKING','IT PRACTISES YOUR VOICE','DO NOT ANSWER IT','THE LOCKERS HELP','RUNNING IS LOUD','IT STOOD WHERE YOU ARE','DOOR 21 IS REAL']:['IT KNOWS YOUR NAME','DO NOT RUN','WE FED IT','THE LIGHTS LIE','IT WAS A PATIENT','LOOK UP','4 BREAKERS THEN OUT','STAY QUIET','NO ONE IS COMING'];let ni=0;
for(const [c,r] of floors){if(ni>=notes.length)break;if(sr()>.16)continue;const w=[[-1,0],[1,0],[0,-1],[0,1]].find(([i,j])=>at(c+i,r+j)==='#');if(!w)continue;const txt=notes[ni++];
 const t=canvasTex(512,256,g=>{g.fillStyle='rgba(112,8,8,.92)';g.font='bold 64px "Rubik Wet Paint",Impact,sans-serif';g.textAlign='center';const ws=txt.split(' '),h=Math.ceil(ws.length/2);g.setTransform(1,-.05,.05,1,0,0);g.fillText(ws.slice(0,h).join(' '),256,110);g.fillText(ws.slice(h).join(' '),256,186);drips(g,512,120,14,'rgba(112,8,8,.7)',110)});
 const nm=std({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});nm.userData.tmp=1;const o=new T.Mesh(plane,nm);o.scale.set(3.2,1.6,1);o.position.set((c+w[0]*.497)*CELL,2.5,(r+w[1]*.497)*CELL);o.rotation.y=Math.atan2(-w[0],-w[1]);world.add(o)}
}
function setExit(open){exitDoor.visible=!open;exitSolid.off=open;exitLight.material.color.set(open?0x35ff6a:0x5a0a05)}

/* ---------- Lights: a few real ones that follow the nearest lamps ---------- */
const hemi=new T.HemisphereLight(0xa9c7b4,0x2a241c,.3);scene.add(hemi);
const pool=[0,1,2].map(()=>{const l=new T.PointLight(0xcfeec8,0,15,1.6);scene.add(l);return l});
const torch=new T.SpotLight(0xfff0d0,1.5,30,.52,.6,1.2);torch.position.set(.25,-.2,0);torch.target.position.set(0,-.1,-5);cam.add(torch,torch.target);
torch.castShadow=true;torch.shadow.mapSize.set(1024,1024);torch.shadow.radius=3;torch.shadow.camera.near=.4;torch.shadow.camera.far=26;torch.shadow.bias=-.004;
let calm=false,alarm=0,dark=0; // "Less flicker" setting
function lights(t,pos,panic,dead){if(theme.out)return;
 for(const l of lamps){const n=Math.sin(t*(3+l.k%3)+l.k)+Math.sin(t*13.7+l.k*3);l.on=!dead&&dark<=0&&(calm?!(l.bad&&l.k%2<1):l.bad?n>.55:!(panic>.5&&n>1.2));const was=l.lit;l.lit=l.on;if(was&&!l.on&&l.bad&&!calm&&l.d<200&&Math.random()<.3)FX.sparks(l.p,7);l.o.material=l.on?M.lampOn:M.lampOff;l.d=l.p.distanceToSquared(pos);l.cone.visible=l.on&&!alarm&&l.d<500}
 lamps.sort((a,b)=>a.d-b.d);pool.forEach((p,i)=>{const l=lamps[i];p.position.copy(l.p);p.position.y=4.6;p.color.set(alarm?0xff2a18:theme.lamp);const want=alarm?.35+.9*Math.max(0,Math.sin(t*(calm?1.5:3.8))):l.on?1.15:0;p.intensity+=(want-p.intensity)*(calm?.08:.5)})}

/* ---------- Collision and movement ---------- */
const RAD=.5,GRAV=18;
const near=p=>{const [c,r]=cellOf(p),o=[];for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const g=grid.get((c+i)+','+(r+j));if(g)for(const s of g)if(!s.off)o.push(s)}return o};
function collide(e){e.ground=e.p.y<=RAD+.03;e.wall=null;if(e.p.y<RAD){e.p.y=RAD;if(e.v.y<0)e.v.y=0}if(e.p.y>CEIL-.6){e.p.y=CEIL-.6;if(e.v.y>0)e.v.y=0}
 for(const s of near(e.p)){if(s.bar&&(e.role==='m'||e.slide>0))continue;const p=e.p,cx=clamp(p.x,s.x0,s.x1),cy=clamp(p.y,s.y0,s.y1),cz=clamp(p.z,s.z0,s.z1);let x=p.x-cx,y=p.y-cy,z=p.z-cz,d=Math.hypot(x,y,z);
  if(d>RAD+.14)continue;
  if(d<1e-5){const o=[[s.y1-p.y,0,1,0],[p.x-s.x0,-1,0,0],[s.x1-p.x,1,0,0],[p.z-s.z0,0,0,-1],[s.z1-p.z,0,0,1]].sort((a,b)=>a[0]-b[0])[0];d=-o[0];[,x,y,z]=o}else{x/=d;y/=d;z/=d}
  if(d<RAD){const k=RAD-d;p.x+=x*k;p.y+=y*k;p.z+=z*k;const vn=e.v.x*x+e.v.y*y+e.v.z*z;if(s.bounce&&y>.6&&vn<1){e.v.y=s.bounce;e.ground=false;e.onBounce?.();continue}if(vn<0){e.v.x-=x*vn;e.v.y-=y*vn;e.v.z-=z*vn}}
  if(y>.6)e.ground=true;else if(s.edge);else if(y>-.4&&(!e.wall||e.wall.full))e.wall={x,z,full:s.full,top:s.y1};else if(s.bar)e.wall={x,z,bar:true,top:s.y1}}
 if(e.p.y<RAD){e.p.y=RAD;if(e.v.y<0)e.v.y=0}}
const inPipe=p=>pipes.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.95&&p.y<1.9);
function grabBar(p){let best=null,bd=2.15;for(const s of swings){const q=V(s.alongZ?s.x:clamp(p.x,s.x-1.5,s.x+1.5),s.y||SWING_Y,s.alongZ?clamp(p.z,s.z-1.5,s.z+1.5):s.z),d=q.distanceTo(p);if(d<bd){bd=d;best=q}}return best}
function advance(e,dt){const n=Math.max(1,Math.ceil(e.v.length()*dt/.25));for(let i=0;i<n;i++){e.p.addScaledVector(e.v,dt/n);collide(e)}}
function move(e,wx,wz,dt){const w=Math.hypot(wx,wz),mon=e.role==='m',flat=Math.hypot(e.v.x,e.v.z);e.wallrun=0;e.swcd=(e.swcd||0)-dt;
 if(mon&&inPipe(e.p)){wx*=.45;wz*=.45} // it has to squeeze through
 if(e.slide>0&&(e.slide-=dt)<=0&&inPipe(e.p))e.slide=.06; // no standing up inside a pipe
 // riding a zip line
 if(e.zip){const z=e.zip,L=z.a.distanceTo(z.b),d=z.b.clone().sub(z.a).divideScalar(L);if(!e.climb||e.zipT>=L-1){e.zip=e.zipP=null;e.swcd=.5;e.v.copy(d).multiplyScalar(e.zipV);e.v.y+=3}
  else{e.zipV=Math.min(15,e.zipV+9*dt);e.zipT+=e.zipV*dt;e.zipP=z.a.clone().addScaledVector(d,e.zipT);e.p.copy(e.zipP);e.p.y-=1.25;e.v.copy(d).multiplyScalar(e.zipV);e.ground=false;e.wall=null;return}}
 if(e.climb&&!mon&&!e.ground&&e.swcd<=0)for(const z of zips){const d=z.b.clone().sub(z.a),L=d.length();d.divideScalar(L);const h=e.p.clone();h.y+=1.1;const t=clamp(h.clone().sub(z.a).dot(d),0,L-2),q=z.a.clone().addScaledVector(d,t);if(q.distanceTo(h)<1.35){e.zip=z;e.zipT=t;e.zipV=4;e.swing=null;e.trick?.('Zip line');return}}
 // swinging from a ceiling bar
 if(e.swing){if(!e.climb){e.swing=null;e.swcd=.3;e.v.multiplyScalar(1.12);e.v.y+=2.6;e.trick?.('Launch')}
  else{e.v.y-=gravOf(e)*dt;e.v.x+=wx*dt*1.5;e.v.z+=wz*dt*1.5;e.climbing=false;advance(e,dt);const d=e.p.clone().sub(e.swing),l=d.length()||.01;if(l>1.35){d.divideScalar(l);e.p.copy(e.swing).addScaledVector(d,Math.max(1.35,l-7*dt));const o=e.v.dot(d);if(o>0)e.v.addScaledVector(d,-o)}e.stam=Math.min(1,e.stam+dt/4);return}}
 if(e.climb&&!mon&&!e.ground&&!e.wall&&e.swcd<=0){const b=grabBar(e.p);if(b){e.swing=b;e.slide=0;e.trick?.('Swing');return}}
 // running into something low carries you over it
 if(e.run>.3&&!mon&&e.ground&&e.wall&&!e.wall.full&&!e.wall.bar&&e.wall.top<1.8&&w>1&&-(e.wall.x*wx+e.wall.z*wz)/w>.7){e.v.y=7.9;e.vault={x:-e.wall.x,z:-e.wall.z,t:.6,sp:7};e.ground=false;e.trick?.('Vault')}
 const push=e.wall&&w>.5&&-(e.wall.x*wx+e.wall.z*wz)/w>.6;
 const climb=e.wall&&(mon?push&&!e.wall.full:e.climb&&e.stam>0);
 if(climb){e.v.set(-e.wall.x*1.5+(mon?0:wx*.35),mon?3.1:e.arm?e.armPull:3.5,-e.wall.z*1.5+(mon?0:wz*.35));e.vault={x:-e.wall.x,z:-e.wall.z,t:.25};if(!mon)e.stam=Math.max(0,e.stam-dt/3*(e.gripK||1)*(e.arm?.45:1))}
 else{const keep=!e.ground&&flat>w&&w>1&&(e.v.x*wx+e.v.z*wz)>.6*flat*w,k=e.slide>0&&!e.bot?0:Math.min(1,(e.ground?12:keep?.5:3)*dt);if(e.slide>0&&!e.bot){e.v.x*=Math.exp(-.7*dt);e.v.z*=Math.exp(-.7*dt)}
e.v.x+=(wx-e.v.x)*k;e.v.z+=(wz-e.v.z)*k;
  if(e.vault&&(e.vault.t-=dt)>0&&!e.wall&&!e.ground){e.v.x=e.vault.x*(e.vault.sp||3.6);e.v.z=e.vault.z*(e.vault.sp||3.6);e.v.y=Math.max(e.v.y,e.vault.sp?1:3.6);e.vault=null}
  const along=e.wall&&flat>4.5&&w>1&&(e.v.x*wx+e.v.z*wz)>.5*flat*w;
  if(!mon&&!e.bot&&!e.ground&&e.wall?.full&&along&&e.v.y<3.5&&e.wr>0){if(!e.wrOn)e.trick?.('Wall run');e.wrOn=true;e.wr-=dt;e.v.y+=(.5-e.v.y)*Math.min(1,9*dt);e.v.x-=e.wall.x*.6;e.v.z-=e.wall.z*.6;e.wallrun=Math.sign(e.wall.x*-e.v.z+e.wall.z*e.v.x)||1}
  else{e.v.y-=gravOf(e)*dt;if(e.wrOn&&!e.wall)e.wrOn=false}
  if(e.ground){e.wr=1.15;e.wrOn=false}if(e.ground)e.stam=Math.min(1,e.stam+dt/2.5)}
 e.climbing=!!climb;advance(e,dt)}
function sees(a,b){const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.8);for(let i=1;i<n;i++)if(at(Math.round((a.x+(b.x-a.x)*i/n)/CELL),Math.round((a.z+(b.z-a.z)*i/n)/CELL))==='#')return false;return true}
/* how many steps every cell is from one place: used by the AI to find its way */
function field(c,r){const f=new Int16Array(COLS*ROWS).fill(-1);if(at(c,r)==='#')return f;const q=[[c,r]];f[r*COLS+c]=0;for(let i=0;i<q.length;i++){const [x,y]=q[i];for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b;if(walk(X,Y)&&f[Y*COLS+X]<0){f[Y*COLS+X]=f[y*COLS+x]+1;q.push([X,Y])}}}return f}

