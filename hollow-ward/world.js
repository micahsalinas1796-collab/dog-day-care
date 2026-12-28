/* The building: map, textures, lights and collision. */
const T=THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),rnd=(a,b)=>a+Math.random()*(b-a),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const CELL=4,WALL_H=6,SWING_Y=3.9;
/* # wall  . floor  c crate  C tall locker block  T tank  D desk  P walkway you can go under or over
   B breaker  E exit  S survivor start  M monster start */
const MAP=[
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
const ROWS=MAP.length,COLS=MAP[0].length,at=(c,r)=>MAP[r]?.[c]??'#',walk=(c,r)=>'.PBESM'.includes(at(c,r));
const cellOf=p=>[Math.round(p.x/CELL),Math.round(p.z/CELL)];
const cellsOf=ch=>{const o=[];MAP.forEach((row,r)=>[...row].forEach((k,c)=>k===ch&&o.push([c,r])));return o};
let seed=7;const sr=()=>(seed=(seed*16807)%2147483647)/2147483647; // same building for everyone

const gl=new T.WebGLRenderer({canvas:document.getElementById('c'),antialias:true,powerPreference:'high-performance'});
gl.outputEncoding=T.sRGBEncoding;gl.shadowMap.enabled=true;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(75,1,.05,70);scene.add(cam);
scene.background=new T.Color(0x020303);scene.fog=new T.FogExp2(0x050807,.055);
const lin=c=>new T.Color(c).convertSRGBToLinear();

/* ---------- Textures drawn in code ---------- */
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t}
function grime(g,w,h,n,a=.12){for(let i=0;i<n;i++){const x=sr()*w,y=sr()*h,r=8+sr()*w*.22,q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,`rgba(${sr()<.3?'58,30,12':'8,10,6'},${a*(.5+sr())})`);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(0,0,w,h)}for(let i=0;i<w*8;i++){g.fillStyle=`rgba(${sr()<.5?0:200},${sr()<.5?0:200},160,${sr()*.09})`;g.fillRect(sr()*w,sr()*h,1+sr()*2,1+sr()*2)}}
function drips(g,w,y,n,c,len){for(let i=0;i<n;i++){const x=sr()*w,l=len*(.2+sr()),q=g.createLinearGradient(0,y,0,y+l);q.addColorStop(0,c);q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(x,y,2+sr()*7,l)}}
const wallTex=canvasTex(512,768,(g,w,h)=>{g.fillStyle='#8f9482';g.fillRect(0,0,w,h);grime(g,w,h,26,.2);
 g.fillStyle='#5d6f63';g.fillRect(0,430,w,338);for(let y=430;y<h;y+=42)for(let x=0;x<w;x+=64){g.fillStyle=`rgba(${sr()*70|0},${50+sr()*70|0},${50+sr()*40|0},.35)`;g.fillRect(x+2,y+2,60,38);g.strokeStyle='#1b211c';g.lineWidth=3;g.strokeRect(x,y,64,42)}
 g.fillStyle='#2b332d';g.fillRect(0,418,w,16);drips(g,w,0,16,'rgba(30,22,8,.75)',420);drips(g,w,434,12,'rgba(12,14,8,.7)',260);grime(g,w,h,18,.35)});
const floorTex=canvasTex(512,512,(g,w,h)=>{for(let y=0;y<4;y++)for(let x=0;x<4;x++){const v=62+sr()*22|0;g.fillStyle=`rgb(${v},${v+4},${v-6})`;g.fillRect(x*128,y*128,128,128);g.strokeStyle='#15180f';g.lineWidth=4;g.strokeRect(x*128,y*128,128,128)}grime(g,w,h,40,.35);g.strokeStyle='rgba(0,0,0,.6)';for(let i=0;i<9;i++){g.lineWidth=1+sr()*2;g.beginPath();let x=sr()*w,y=sr()*h;g.moveTo(x,y);for(let j=0;j<7;j++)g.lineTo(x+=sr()*60-30,y+=sr()*60-30);g.stroke()}});
const ceilTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#4a4c42';g.fillRect(0,0,w,h);grime(g,w,h,16,.4);g.strokeStyle='#14150f';g.lineWidth=6;for(let i=0;i<=2;i++){g.strokeRect(i*128,-9,128,400);g.strokeRect(-9,i*128,400,128)}});
const metalTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#707468';g.fillRect(0,0,w,h);grime(g,w,h,18,.3);drips(g,w,0,14,'rgba(110,48,14,.8)',200);g.strokeStyle='#1c1f1a';g.lineWidth=8;g.strokeRect(4,4,w-8,h-8);g.lineWidth=4;g.beginPath();g.moveTo(8,8);g.lineTo(w-8,h-8);g.stroke();for(let i=0;i<8;i++){g.fillStyle='#22251f';g.beginPath();g.arc(16+i*32,16,4,0,7);g.arc(16+i*32,h-16,4,0,7);g.fill()}});
const skinTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#cfc8bd';g.fillRect(0,0,w,h);grime(g,w,h,26,.4);g.strokeStyle='rgba(70,14,24,.5)';for(let i=0;i<30;i++){g.lineWidth=.6+sr()*2;let x=sr()*w,y=sr()*h;g.beginPath();g.moveTo(x,y);for(let j=0;j<9;j++)g.lineTo(x+=sr()*24-12,y+=sr()*26-6);g.stroke()}});
const M={
 wall:new T.MeshPhongMaterial({map:wallTex,bumpMap:wallTex,bumpScale:.05,specular:0x223322,shininess:18}),
 floor:new T.MeshPhongMaterial({map:floorTex,bumpMap:floorTex,bumpScale:.05,specular:0x556655,shininess:42}),
 ceil:new T.MeshPhongMaterial({map:ceilTex,shininess:4}),
 metal:new T.MeshPhongMaterial({map:metalTex,bumpMap:metalTex,bumpScale:.04,specular:0x666666,shininess:34}),
 dark:new T.MeshPhongMaterial({color:lin('#23251f'),specular:0x444444,shininess:30}),
 glass:new T.MeshPhongMaterial({color:lin('#4d9b72'),emissive:lin('#143d28'),transparent:true,opacity:.36,specular:0xffffff,shininess:90,depthWrite:false}),
 flesh:new T.MeshPhongMaterial({map:skinTex,color:lin('#7d5a50'),specular:0x553333,shininess:50}),
 lampOn:new T.MeshBasicMaterial({color:lin('#dcf5d2'),fog:false}),lampOff:new T.MeshPhongMaterial({color:lin('#30342d')})};

/* ---------- Joins many small shapes into one per material, which keeps phones fast ---------- */
const G3={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(1,1,1,12),ball:new T.SphereGeometry(1,16,12),cone:new T.ConeGeometry(1,1,6)};
class Batch{constructor(){this.m=new Map()}
 add(mat,geo,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){const m=new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),V(sx,sy,sz));(this.m.get(mat)||this.m.set(mat,[]).get(mat)).push([geo,m]);return this}
 build(parent,shadow=true){for(const [mat,l] of this.m){const o=new T.Mesh(Batch.merge(l),mat);o.castShadow=o.receiveShadow=shadow;parent.add(o)}return parent}
 static merge(l){const P=[],N=[],U=[],nm=new T.Matrix3(),v=V();for(const [g0,m] of l){const g=g0.index?g0.toNonIndexed():g0,p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;nm.getNormalMatrix(m);
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m);P.push(v.x,v.y,v.z);v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();N.push(v.x,v.y,v.z);U.push(u?u.getX(i):0,u?u.getY(i):0)}}
  const o=new T.BufferGeometry();for(const [k,a,s] of [['position',P,3],['normal',N,3],['uv',U,2]])o.setAttribute(k,new T.Float32BufferAttribute(a,s));return o}}

/* ---------- Build ---------- */
const swings=[],pipes=[],solids=[],grid=new Map(),lamps=[],breakers=[];
function solid(x,z,w,d,y0,y1,full){const s={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0,y1,full};solids.push(s);const k=Math.round(x/CELL)+','+Math.round(z/CELL);(grid.get(k)||grid.set(k,[]).get(k)).push(s);return s}
let exitDoor,exitSolid,exitLight;
{const b=new Batch();
MAP.forEach((row,r)=>[...row].forEach((k,c)=>{const x=c*CELL,z=r*CELL;
 if(k==='#'){solid(x,z,CELL,CELL,0,WALL_H,true);if([[1,0],[-1,0],[0,1],[0,-1]].some(([i,j])=>at(c+i,r+j)!=='#'&&MAP[r+j]))b.add(M.wall,G3.box,x,WALL_H/2,z,CELL,WALL_H,CELL);return}
 b.add(M.floor,G3.box,x,-.1,z,CELL,.2,CELL);b.add(M.ceil,G3.box,x,WALL_H+.1,z,CELL,.2,CELL);
 if(k==='c'){solid(x,z,2.8,2.8,0,1.6);b.add(M.metal,G3.box,x,.8,z,2.8,1.6,2.8)}
 if(k==='C'){solid(x,z,3,3,0,3);b.add(M.metal,G3.box,x,.75,z,3,1.5,3).add(M.metal,G3.box,x,2.25,z,2.96,1.5,2.96,0,.0,0)}
 if(k==='D'){solid(x,z,1.6,3.4,0,1);b.add(M.metal,G3.box,x,.94,z,1.6,.12,3.4);for(const i of [-1,1])b.add(M.dark,G3.box,x,.45,z+i*1.4,1.4,.9,.3);b.add(M.dark,G3.box,x,1.25,z+.5,.12,.5,.8,0,.3,0).add(M.flesh,G3.ball,x+.2,1.03,z-.7,.28,.06,.4)}
 if(k==='P'){solid(x,z,CELL,CELL,2.7,3);b.add(M.metal,G3.box,x,2.85,z,CELL,.3,CELL);b.add(M.dark,G3.cyl,x+1.8,1.35,z+1.8,.07,2.7,.07)}
 if(k==='T'){solid(x,z,2.2,2.2,0,WALL_H,true);b.add(M.dark,G3.cyl,x,.4,z,1.25,.8,1.25).add(M.dark,G3.cyl,x,5.2,z,1.25,1.6,1.25).add(M.glass,G3.cyl,x,2.6,z,1.05,3.7,1.05);
  // something that used to be a patient
  const q=sr()*6;b.add(M.flesh,G3.ball,x,3.2,z,.3,.42,.32).add(M.flesh,G3.ball,x,2.4,z,.34,.6,.26);for(let i=0;i<7;i++)b.add(M.flesh,G3.cyl,x+Math.cos(q+i)*.4,1.8+sr()*.8,z+Math.sin(q+i)*.4,.04,1.3,.04,sr()-.5,0,sr()-.5)}
 if((c*3+r*5)%4===0&&k!=='T'){const o=new T.Mesh(new T.BoxGeometry(1.7,.1,.4),M.lampOn);o.position.set(x,k==='P'?5.9:5.92,z);scene.add(o);lamps.push({o,p:V(x,5.5,z),k:sr()*100,bad:sr()<.45,on:true})}
 if(sr()<.4&&k!=='T'){const d=sr()<.5;b.add(M.dark,G3.cyl,x+(d?0:1.2),5.6,z+(d?1.2:0),.11,CELL,.11,d?0:Math.PI/2,0,d?Math.PI/2:0)}
 if(sr()<.22)for(let i=0;i<3;i++){const h=.5+sr()*1.4;b.add(M.dark,G3.cyl,x+sr()*2-1,WALL_H-h/2,z+sr()*2-1,.025,h,.025,sr()*.2,0,sr()*.2)}
}));
b.build(scene);
// breakers sit on the nearest wall
for(const [c,r] of cellsOf('B')){const [i,j]=[[-1,0],[1,0],[0,-1],[0,1]].find(([i,j])=>at(c+i,r+j)==='#'),x=(c+i*.47)*CELL,z=(r+j*.47)*CELL,g=new T.Group();
 new Batch().add(M.metal,G3.box,0,0,0,1,1.5,.25).add(M.dark,G3.box,0,.05,.14,.75,1.1,.06).build(g);
 const bulb=new T.Mesh(G3.ball,new T.MeshBasicMaterial({color:0xff1808,fog:false}));bulb.position.set(0,.95,.1);bulb.scale.setScalar(.11);g.add(bulb);
 const lever=new T.Mesh(G3.box,new T.MeshPhongMaterial({color:lin('#c22a18')}));lever.scale.set(.12,.6,.12);lever.position.set(0,.2,.25);g.add(lever);
 g.position.set(x,1.4,z);g.rotation.y=Math.atan2(-i,-j);scene.add(g);breakers.push({p:V(x,1,z),bulb,lever})}
// exit
{const [c,r]=cellsOf('E')[0],x=c*CELL-1.8,z=r*CELL;exitSolid=solid(x,z,.5,CELL,0,WALL_H,true);solid(c*CELL+2.2,z,.4,CELL,0,WALL_H,true);
 exitDoor=new T.Group();new Batch().add(M.metal,G3.box,0,1.6,0,.4,3.2,4).add(M.wall,G3.box,0,4.6,0,.5,2.8,4).add(M.dark,G3.box,-.25,1.5,0,.1,.25,3).build(exitDoor);exitDoor.position.set(x,0,z);scene.add(exitDoor);
 exitLight=new T.Mesh(G3.box,new T.MeshBasicMaterial({color:0x5a0a05,fog:false}));exitLight.scale.set(.15,.35,1.6);exitLight.position.set(x-.35,3.7,z);scene.add(exitLight)}
// parkour: low pipes to slide under or jump over, and ceiling bars to swing from
{const p=new Batch(),rust=new T.MeshPhongMaterial({map:metalTex,color:lin('#d08a3a'),specular:0x666666,shininess:40});let n=0;
MAP.forEach((row,r)=>[...row].forEach((k,c)=>{if(k!=='.')return;const ns=at(c,r-1)==='#'&&at(c,r+1)==='#',ew=at(c-1,r)==='#'&&at(c+1,r)==='#',x=c*CELL,z=r*CELL;
 if(ns!==ew&&++n%5===2){const s=solid(x,z,ns?.4:CELL,ns?CELL:.4,.8,1.45);s.bar=true;pipes.push(V(x,1,z));for(const y of [.98,1.28])p.add(M.metal,G3.cyl,x,y,z,.15,CELL,.15,ns?Math.PI/2:0,0,ns?0:Math.PI/2);return}
 if((c+r)%2===0&&(ns!==ew||!ns)){const alongZ=ns||!ew&&r%2===0;swings.push({x,z,alongZ});p.add(rust,G3.cyl,x,SWING_Y,z,.07,3.4,.07,alongZ?Math.PI/2:0,0,alongZ?0:Math.PI/2);for(const s of [-1.5,1.5])p.add(M.dark,G3.cyl,x+(alongZ?0:s),(WALL_H+SWING_Y)/2,z+(alongZ?s:0),.035,WALL_H-SWING_Y,.035)}}));p.build(scene)}
// blood, and things people wrote
const blood=canvasTex(256,256,(g,w)=>{for(let i=0;i<60;i++){g.fillStyle=`rgba(${50+sr()*50|0},2,4,${.4+sr()*.5})`;const a=sr()*7,d=sr()*sr()*110;g.beginPath();g.ellipse(128+Math.cos(a)*d,128+Math.sin(a)*d,3+sr()*24,3+sr()*16,sr()*3,0,7);g.fill()}});
const bm=new T.MeshPhongMaterial({map:blood,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,shininess:90,specular:0x551111});
const plane=new T.PlaneGeometry(1,1),bb=new Batch(),floors=[];MAP.forEach((row,r)=>[...row].forEach((k,c)=>'.P'.includes(k)&&floors.push([c,r])));
for(let i=0;i<34;i++){const [c,r]=floors[sr()*floors.length|0],s=1.5+sr()*2.4;bb.add(bm,plane,c*CELL+sr()-.5,.012+i*.0004,r*CELL+sr()-.5,s,s*(.6+sr()),1,-Math.PI/2,0,sr()*6)}
bb.build(scene,false);
const notes=['IT KNOWS YOUR NAME','DO NOT RUN','WE FED IT','THE LIGHTS LIE','IT WAS A PATIENT','LOOK UP','4 BREAKERS THEN OUT','STAY QUIET','NO ONE IS COMING'];let ni=0;
for(const [c,r] of floors){if(ni>=notes.length)break;if(sr()>.16)continue;const w=[[-1,0],[1,0],[0,-1],[0,1]].find(([i,j])=>at(c+i,r+j)==='#');if(!w)continue;const txt=notes[ni++];
 const t=canvasTex(512,256,g=>{g.fillStyle='rgba(112,8,8,.92)';g.font='bold 64px "Rubik Wet Paint",Impact,sans-serif';g.textAlign='center';const ws=txt.split(' '),h=Math.ceil(ws.length/2);g.setTransform(1,-.05,.05,1,0,0);g.fillText(ws.slice(0,h).join(' '),256,110);g.fillText(ws.slice(h).join(' '),256,186);drips(g,512,120,14,'rgba(112,8,8,.7)',110)});
 const o=new T.Mesh(plane,new T.MeshPhongMaterial({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));o.scale.set(3.2,1.6,1);o.position.set((c+w[0]*.497)*CELL,2.5,(r+w[1]*.497)*CELL);o.rotation.y=Math.atan2(-w[0],-w[1]);scene.add(o)}
}
function setExit(open){exitDoor.visible=!open;exitSolid.off=open;exitLight.material.color.set(open?0x35ff6a:0x5a0a05)}

/* ---------- Lights: a few real ones that follow the nearest lamps ---------- */
const hemi=new T.HemisphereLight(0xa9c7b4,0x2a241c,.3);scene.add(hemi);
const pool=[0,1,2].map(()=>{const l=new T.PointLight(0xcfeec8,0,15,1.6);scene.add(l);return l});
const torch=new T.SpotLight(0xfff0d0,1.5,30,.52,.6,1.2);torch.position.set(.25,-.2,0);torch.target.position.set(0,-.1,-5);cam.add(torch,torch.target);
torch.castShadow=true;torch.shadow.mapSize.set(512,512);torch.shadow.camera.near=.4;torch.shadow.camera.far=26;torch.shadow.bias=-.004;
let calm=false; // "Less flicker" setting
function lights(t,pos,panic,dead){
 for(const l of lamps){const n=Math.sin(t*(3+l.k%3)+l.k)+Math.sin(t*13.7+l.k*3);l.on=!dead&&(calm?!(l.bad&&l.k%2<1):l.bad?n>.55:!(panic>.5&&n>1.2));l.o.material=l.on?M.lampOn:M.lampOff;l.d=l.p.distanceToSquared(pos)}
 lamps.sort((a,b)=>a.d-b.d);pool.forEach((p,i)=>{const l=lamps[i];p.position.copy(l.p);p.position.y=4.6;const want=l.on?1.15:0;p.intensity+=(want-p.intensity)*(calm?.08:.5)})}

/* ---------- Collision and movement ---------- */
const near=p=>{const [c,r]=cellOf(p),o=[];for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const g=grid.get((c+i)+','+(r+j));if(g)for(const s of g)if(!s.off)o.push(s)}return o};
const RAD=.5,GRAV=18;
function collide(e){e.ground=e.p.y<=RAD+.03;e.wall=null;if(e.p.y<RAD){e.p.y=RAD;if(e.v.y<0)e.v.y=0}if(e.p.y>WALL_H-.6){e.p.y=WALL_H-.6;if(e.v.y>0)e.v.y=0}
 for(const s of near(e.p)){if(s.bar&&(e.role==='m'||e.slide>0))continue;const p=e.p,cx=clamp(p.x,s.x0,s.x1),cy=clamp(p.y,s.y0,s.y1),cz=clamp(p.z,s.z0,s.z1);let x=p.x-cx,y=p.y-cy,z=p.z-cz,d=Math.hypot(x,y,z);
  if(d>RAD+.14)continue;
  if(d<1e-5){const o=[[s.y1-p.y,0,1,0],[p.x-s.x0,-1,0,0],[s.x1-p.x,1,0,0],[p.z-s.z0,0,0,-1],[s.z1-p.z,0,0,1]].sort((a,b)=>a[0]-b[0])[0];d=-o[0];[,x,y,z]=o}else{x/=d;y/=d;z/=d}
  if(d<RAD){const k=RAD-d;p.x+=x*k;p.y+=y*k;p.z+=z*k;const vn=e.v.x*x+e.v.y*y+e.v.z*z;if(vn<0){e.v.x-=x*vn;e.v.y-=y*vn;e.v.z-=z*vn}}
  if(y>.6)e.ground=true;else if(y>-.4&&(!e.wall||e.wall.full))e.wall={x,z,full:s.full,top:s.y1};else if(s.bar)e.wall={x,z,bar:true,top:s.y1}}
 if(e.p.y<RAD){e.p.y=RAD;if(e.v.y<0)e.v.y=0}}
const inPipe=p=>pipes.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.95&&p.y<1.9);
function grabBar(p){let best=null,bd=2.15;for(const s of swings){const q=V(s.alongZ?s.x:clamp(p.x,s.x-1.5,s.x+1.5),SWING_Y,s.alongZ?clamp(p.z,s.z-1.5,s.z+1.5):s.z),d=q.distanceTo(p);if(d<bd){bd=d;best=q}}return best}
function advance(e,dt){const n=Math.max(1,Math.ceil(e.v.length()*dt/.25));for(let i=0;i<n;i++){e.p.addScaledVector(e.v,dt/n);collide(e)}}
function move(e,wx,wz,dt){const w=Math.hypot(wx,wz),mon=e.role==='m',flat=Math.hypot(e.v.x,e.v.z);e.wallrun=0;e.swcd=(e.swcd||0)-dt;
 if(mon&&inPipe(e.p)){wx*=.45;wz*=.45} // it has to squeeze through
 if(e.slide>0&&(e.slide-=dt)<=0&&inPipe(e.p))e.slide=.06; // no standing up inside a pipe
 // swinging from a ceiling bar
 if(e.swing){if(!e.climb){e.swing=null;e.swcd=.3;e.v.multiplyScalar(1.12);e.v.y+=2.6;e.trick?.('Launch')}
  else{e.v.y-=GRAV*dt;e.v.x+=wx*dt*1.5;e.v.z+=wz*dt*1.5;e.climbing=false;advance(e,dt);const d=e.p.clone().sub(e.swing),l=d.length()||.01;if(l>1.35){d.divideScalar(l);e.p.copy(e.swing).addScaledVector(d,Math.max(1.35,l-7*dt));const o=e.v.dot(d);if(o>0)e.v.addScaledVector(d,-o)}e.stam=Math.min(1,e.stam+dt/4);return}}
 if(e.climb&&!mon&&!e.ground&&!e.wall&&e.swcd<=0){const b=grabBar(e.p);if(b){e.swing=b;e.slide=0;e.trick?.('Swing');return}}
 // running into something low carries you over it
 if(e.run>.3&&!mon&&e.ground&&e.wall&&!e.wall.full&&!e.wall.bar&&e.wall.top<1.8&&w>1&&-(e.wall.x*wx+e.wall.z*wz)/w>.7){e.v.y=7.9;e.vault={x:-e.wall.x,z:-e.wall.z,t:.6,sp:7};e.ground=false;e.trick?.('Vault')}
 const push=e.wall&&w>.5&&-(e.wall.x*wx+e.wall.z*wz)/w>.6;
 const climb=e.wall&&(mon?push&&!e.wall.full:e.climb&&e.stam>0);
 if(climb){e.v.set(-e.wall.x*1.5+(mon?0:wx*.35),mon?3.1:3.5,-e.wall.z*1.5+(mon?0:wz*.35));e.vault={x:-e.wall.x,z:-e.wall.z,t:.25};if(!mon)e.stam=Math.max(0,e.stam-dt/3)}
 else{const keep=!e.ground&&flat>w&&w>1&&(e.v.x*wx+e.v.z*wz)>.6*flat*w,k=e.slide>0&&!e.bot?0:Math.min(1,(e.ground?12:keep?.5:3)*dt);if(e.slide>0&&!e.bot){e.v.x*=Math.exp(-.7*dt);e.v.z*=Math.exp(-.7*dt)}
e.v.x+=(wx-e.v.x)*k;e.v.z+=(wz-e.v.z)*k;
  if(e.vault&&(e.vault.t-=dt)>0&&!e.wall&&!e.ground){e.v.x=e.vault.x*(e.vault.sp||3.6);e.v.z=e.vault.z*(e.vault.sp||3.6);e.v.y=Math.max(e.v.y,e.vault.sp?1:3.6);e.vault=null}
  const along=e.wall&&flat>4.5&&w>1&&(e.v.x*wx+e.v.z*wz)>.5*flat*w;
  if(!mon&&!e.bot&&!e.ground&&e.wall?.full&&along&&e.v.y<3.5&&e.wr>0){if(!e.wrOn)e.trick?.('Wall run');e.wrOn=true;e.wr-=dt;e.v.y+=(.5-e.v.y)*Math.min(1,9*dt);e.v.x-=e.wall.x*.6;e.v.z-=e.wall.z*.6;e.wallrun=Math.sign(e.wall.x*-e.v.z+e.wall.z*e.v.x)||1}
  else{e.v.y-=GRAV*dt;if(e.wrOn&&!e.wall)e.wrOn=false}
  if(e.ground){e.wr=1.15;e.wrOn=false}if(e.ground)e.stam=Math.min(1,e.stam+dt/2.5)}
 e.climbing=!!climb;advance(e,dt)}
function sees(a,b){const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.8);for(let i=1;i<n;i++)if(at(Math.round((a.x+(b.x-a.x)*i/n)/CELL),Math.round((a.z+(b.z-a.z)*i/n)/CELL))==='#')return false;return true}
/* how many steps every cell is from one place: used by the AI to find its way */
function field(c,r){const f=new Int16Array(COLS*ROWS).fill(-1);if(at(c,r)==='#')return f;const q=[[c,r]];f[r*COLS+c]=0;for(let i=0;i<q.length;i++){const [x,y]=q[i];for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b;if(walk(X,Y)&&f[Y*COLS+X]<0){f[Y*COLS+X]=f[y*COLS+x]+1;q.push([X,Y])}}}return f}
