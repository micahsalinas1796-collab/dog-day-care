/* The Yard: an outdoor practice course behind the hospital. Each colour teaches one move. */
const YARD=Array.from({length:21},(_,r)=>r===0||r===20?'#'.repeat(21):r===18?'#........SSS........#':'#'+'.'.repeat(19)+'#');
const zips=[],bouncers=[],lanterns=[],rings=[];
const moon=new T.DirectionalLight(0xb9cdf5,1.15);moon.visible=false;moon.castShadow=true;moon.shadow.mapSize.set(2048,2048);moon.shadow.bias=-.0008;moon.shadow.normalBias=.04;Object.assign(moon.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:1,far:120});scene.add(moon,moon.target);
const paint=c=>paint[c]??=std({...metalSet,color:lin(c),roughness:1,metalness:.15,envMapIntensity:.8}),ORANGE='#e0762c',YELLOW='#e3bb2e',TEAL='#3aa79a',RED='#c8443a',VIOLET='#8a6bd0',WHITE='#d5d3c4',GREEN='#6fae46';
const grassSet=pbr(512,512,(g,H,Q,w,h)=>{g.fillStyle='#3a4427';g.fillRect(0,0,w,h);Q.fillStyle='#e8e8e8';Q.fillRect(0,0,w,h);blobs(g,w,h,40,'rgba(70,58,34,.22)',20,90);blobs(g,w,h,26,'rgba(28,38,20,.3)',20,80);for(let i=0;i<9000;i++){const x=sr()*w,y=sr()*h,a=sr()*7,l=5+sr()*9,v=sr();for(const [c,s] of [[g,`rgba(${50+v*60|0},${62+v*58|0},${30+v*24|0},.5)`],[H,`rgba(${v*255|0},${v*255|0},${v*255|0},.4)`]]){c.strokeStyle=s;c.lineWidth=1.2;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);c.stroke()}}},2.2);
const grassM=std({...grassSet,roughness:1,envMapIntensity:.3}),bladeM=std({color:lin('#66753a'),roughness:.9,side:T.DoubleSide,envMapIntensity:.3}),wind={value:0};bladeM.onBeforeCompile=s=>{s.uniforms.wind=wind;s.vertexShader='uniform float wind;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat q=transformed.y*transformed.y*1.6;transformed.x+=sin(wind*1.7+position.x*.35+position.z*.2)*q*.35;transformed.z+=cos(wind*1.3+position.x*.2)*q*.2;')};
/* a painted block whose texture keeps its size however big the block is */
function block(b,mat,x,y0,z,w,h,d,o={}){const g=new T.BoxGeometry(w,h,d),u=g.attributes.uv,n=g.attributes.normal;for(let i=0;i<u.count;i++){const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i));u.setXY(i,u.getX(i)*(nx>.5?d:w)/2.5,u.getY(i)*(ny>.5?d:h)/2.5)}b.add(mat,g,x,y0+h/2,z);
 if(o.edge!==false&&h>.25)for(const i of [-1,1]){b.add(M.dark,G3.box,x,y0+h-.03,z+i*(d/2),w+.06,.09,.06).add(M.dark,G3.box,x+i*(w/2),y0+h-.03,z,.06,.09,d+.06)}
 if(o.solid===false)return;const s={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0,y1:y0+h,full:!!o.full,bounce:o.bounce};solids.push(s);for(let c=Math.round(s.x0/CELL);c<=Math.round(s.x1/CELL);c++)for(let r=Math.round(s.z0/CELL);r<=Math.round(s.z1/CELL);r++){const k=c+','+r;(grid.get(k)||grid.set(k,[]).get(k)).push(s)}return s}
function sign(x,z,yaw,a,t,c){const o=new T.Group(),b=new Batch();for(const i of [-1,1])b.add(M.wood,G3.box,i*.95,.95,-.05,.1,1.9,.1);b.add(M.wood,G3.box,0,1.55,-.02,2.3,1.05,.07).build(o);
 const tx=canvasTex(512,232,g=>{g.fillStyle='#17120b';g.fillRect(0,0,512,232);g.fillStyle=c;g.fillRect(0,0,512,14);g.textAlign='center';g.font='bold 74px "Rubik Wet Paint",Impact,sans-serif';g.fillText(a,256,98,490);g.fillStyle='#e9dfc4';g.font='31px "Special Elite",monospace';const l=t.split('|');l.forEach((s,i)=>g.fillText(s,256,150+i*42,490))}),m=std({map:tx,roughness:.8,emissive:0xffffff,emissiveMap:tx,emissiveIntensity:.35});m.userData.tmp=1;const f=new T.Mesh(plane,m);f.scale.set(2.2,.98,1);f.position.set(0,1.55,.022);o.add(f);o.position.set(x,0,z);o.rotation.y=yaw;world.add(o)}
let watcher=null,sky=null;
function buildYard(){sr();const b=new Batch(),P=[[40,1.6,65],[40,1.6,45],[20,1.2,44],[12.8,2.3,27.5],[14,6.2,10],[42,6.3,10],[64,6.2,10],[66,4.8,34.5],[66,1.5,50],[40,1.7,69.5]];
 // ground, fence and what lies past it
 const gg=new T.PlaneGeometry(260,260),uv=gg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*52,uv.getY(i)*52);b.add(grassM,gg,40,0,40,1,1,1,-Math.PI/2,0,0);
 for(const [x,z,w,d] of [[40,2,80,.4],[40,78,80,.4],[2,40,.4,80],[78,40,.4,80]]){solidWide(x,z,w,d,0,40);const n=w>d;for(let i=-19;i<=19;i++){const X=n?x+i*2:x,Z=n?z:z+i*2;b.add(M.dark,G3.cyl,X,1.7,Z,.045,3.4,.045);if(i%4===0)b.add(M.wall,G3.box,X,1.75,Z,.5,3.5,.5).add(M.dark,G3.box,X,3.55,Z,.62,.14,.62)}for(const y of [.35,1.7,3.1])b.add(M.dark,G3.box,x,y,z,n?w:.05,.05,n?.05:d);for(let i=-150;i<150;i++)b.add(M.dark,G3.cyl,n?x+i*.265:x,1.7,n?z:z+i*.265,.013,2.9,.013)}
 b.add(grassM,G3.ball,-34,-6,20,34,16,46).add(grassM,G3.ball,118,-6,46,34,19,50).add(grassM,G3.ball,40,-8,122,70,19,32);
 for(let i=0;i<26;i++){const a=i*.242,R=56+sr()*22,x=40+Math.cos(a)*R,z=44+Math.sin(a)*R;if(z<0)continue;const h=6+sr()*6,yy=Math.max(0,(R-52)*.12);b.add(M.dark,G3.cyl,x,yy+h/2,z,.22,h,.22,(sr()-.5)*.15,0,(sr()-.5)*.15);for(let k=0;k<7;k++){const q=sr()*6.28,l=1.4+sr()*2.4,y=yy+h*(.45+k*.08);b.add(M.dark,G3.cyl,x+Math.cos(q)*l*.42,y+l*.34,z+Math.sin(q)*l*.42,.06,l,.06,Math.sin(q)*.9,0,-Math.cos(q)*.9)}}
 // the hospital, with a few windows still lit
 b.add(M.wall,new T.BoxGeometry(96,24,14),40,12,-15).add(M.dark,G3.box,40,24.4,-15,98,.8,15).add(M.wall,new T.BoxGeometry(20,34,16),40,17,-14).add(M.dark,new T.ConeGeometry(13,9,4),40,38.5,-14,1,1,.85,0,Math.PI/4,0);
 const lit=new T.MeshBasicMaterial({color:lin('#ffc765').multiplyScalar(1.5),fog:false}),off=std({color:lin('#0b1014'),roughness:.12,envMapIntensity:1.6});const wins=[];for(let f=0;f<5;f++)for(let i=0;i<19;i++){const x=-4+i*4.9,z=Math.abs(x-40)<10?-5.95:-7.95,y=3.4+f*4.4;const on=sr()<.09;b.add(on?lit:off,G3.box,x,y,z,1.7,2.5,.06).add(M.dark,G3.box,x,y,z+.05,.08,2.5,.05).add(M.dark,G3.box,x,y,z+.05,1.7,.08,.05).add(M.dark,G3.box,x,y-1.32,z+.1,2,.14,.3);if(on&&f>0)wins.push([x,y,z])}
 watcher=new T.Group();new Batch().add(VOID,G3.ball,0,.45,0,.24,.34,.05).add(VOID,G3.cyl,0,-.35,0,.12,1.2,.04).add(VOID,G3.cyl,-.42,-.3,0,.05,1.3,.03,0,0,-.25).add(VOID,G3.cyl,.42,-.3,0,.05,1.3,.03,0,0,.25).build(watcher,false);watcher.wins=wins.length?wins:[[40,12,-5.95]];watcher.t=0;world.add(watcher);
 // floodlights
 for(const [x,z] of [[8,72],[72,72],[8,8],[72,20],[30,30]]){b.add(M.metal,G3.cyl,x,4.5,z,.12,9,.12).add(M.dark,G3.box,x,9.1,z,1.4,.5,.4);const o=new T.Mesh(new T.BoxGeometry(1.2,.34,.06),M.lampOn);o.position.set(x,9.1,z+.24);world.add(o);lamps.push({p:V(x,8.8,z)})}

 // ORANGE vault lane
 for(const z of [60,55,50])block(b,paint(ORANGE),40,0,z,5,1.25,1.1);sign(45,62,-.5,'VAULT','Run straight at it|to go over',ORANGE);
 // YELLOW slide pipes
 for(const x of [35,25.5]){solid(x,44,.4,7,.8,1.45).bar=true;const s=solids[solids.length-1];for(const r of [10,12])(grid.get(Math.round(x/CELL)+','+r)||grid.set(Math.round(x/CELL)+','+r,[]).get(Math.round(x/CELL)+','+r)).push(s);for(const y of [.98,1.28])b.add(paint(YELLOW),G3.cyl,x,y,44,.15,7,.15,Math.PI/2,0,0);for(const i of [-1,1])b.add(M.dark,G3.box,x,.85,44+i*3.6,.35,1.7,.35);for(let i=-3;i<=3;i++)pipes.push(V(x,1,44+i))}sign(36,38.8,.9,'SLIDE','Go under, then jump|for a long jump',YELLOW);
 // TEAL wall run
 block(b,paint(TEAL),11.2,0,29,.8,4.6,20,{full:true});block(b,paint(TEAL),16.8,0,29,.8,4.6,20,{full:true});sign(20,41,.4,'WALL RUN','Jump along the wall|then jump again',TEAL);
 // RED tower
 block(b,paint(RED),14,0,10,6,5,6);for(let i=0;i<5;i++)for(let k=0;k<4;k++)b.add(paint(WHITE),G3.ball,11.8+k*1.4+(i%2)*.4,.8+i*.9,13.02,.16,.11,.11);sign(20.5,15.5,-.5,'CLIMB','Hold GRAB on the wall|Rest at the top',RED);
 // VIOLET swing bars
 for(const x of [21,26,31,36]){swings.push({x,z:10,alongZ:true,y:7.4});b.add(paint(VIOLET),G3.cyl,x,7.4,10,.075,4,.075,Math.PI/2,0,0);for(const i of [-1,1])b.add(M.dark,G3.cyl,x,3.7,10+i*2,.09,7.4,.09)}sign(28,16,0,'SWING','Hold GRAB by a bar|Let go to fly',VIOLET);block(b,paint(VIOLET),42,0,10,4,4.6,4);
 // WHITE stepping posts
 for(const [x,z,h] of [[46.8,9,4.6],[51,11.6,4.2],[55.2,8.8,4.7],[59.4,11,4.4]])block(b,paint(WHITE),x,0,z,1.7,h,1.7);block(b,paint(WHITE),65,0,10,4.4,5,4);sign(54,17,0,'STEP','Small jumps|Keep moving',WHITE);
 // high runway and the gap
 block(b,paint(ORANGE),66,4.6,18.5,2.6,.4,13);for(const z of [15,24])block(b,M.dark,66,0,z,.5,4.6,.5,{edge:false});block(b,paint(ORANGE),66,0,34.5,5,3.6,6);sign(71,28,-1.2,'LONG JUMP','Slide off the end|and jump late',ORANGE);
 // TEAL canyon: kick from wall to wall
 block(b,paint(TEAL),63.4,0,45,.8,7,9,{full:true});block(b,paint(TEAL),68.6,0,45,.8,7,9,{full:true});
 // the way home
 for(const [x,z] of [[61,58],[55,61],[50,66]])block(b,paint(RED),x,0,z,3,1.2,1.1);
 // GREEN bounce pads and a play tower with a zip line
 for(const [x,z] of [[24,58],[30,62],[24,66],[52,30],[40,30]]){block(b,paint(GREEN),x,0,z,2.6,.35,2.6,{bounce:14.5});bouncers.push(V(x,.4,z))}sign(33.5,57,.4,'BOUNCE','Land on green|Turn in the air',GREEN);
 block(b,paint(TEAL),30,0,24,3.4,3.4,3.4);block(b,paint(YELLOW),36,0,27,3,5.6,3);block(b,paint(RED),52,0,38,7,5,7);block(b,paint(ORANGE),52,5,38,4.6,4.6,4.6);block(b,paint(YELLOW),52,9.6,38,2.4,3.6,2.4);
 const A=V(52,15,38),B=V(18,2.9,62);zips.push({a:A,b:B});{const d=B.clone().sub(A),m=A.clone().add(B).multiplyScalar(.5),o=new T.Mesh(new T.CylinderGeometry(.03,.03,d.length(),6),M.dark);o.position.copy(m);o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());o.castShadow=true;world.add(o);b.add(M.metal,G3.cyl,52,14.1,38,.08,1.9,.08).add(M.metal,G3.cyl,18,1.45,62,.1,2.9,.1)}sign(47,44,.5,'ZIP LINE','Climb to the top|Hold GRAB to ride',VIOLET);
 b.build(world);
 // grass, blowing in the wind
 {const p=[],n=[];for(let i=0;i<4200;i++){const x=3+sr()*74,z=3+sr()*74,a=sr()*3.14,h=.16+sr()*.3;if(solids.some(s=>s.y0<.5&&x>s.x0-.1&&x<s.x1+.1&&z>s.z0-.1&&z<s.z1+.1))continue;const c=Math.cos(a)*.035,s=Math.sin(a)*.035;for(let k=0;k<3;k++){const ox=(sr()-.5)*.3,oz=(sr()-.5)*.3,l=(sr()-.5)*.16;p.push(x+ox-c,0,z+oz-s,x+ox+c,0,z+oz+s,x+ox+l,h,z+oz+l);for(let q=0;q<3;q++)n.push(0,1,0)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));const o=new T.Mesh(g,bladeM);o.receiveShadow=true;world.add(o)}
 // dusk
 const sm=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{t:wind},vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',fragmentShader:`uniform float t;varying vec3 d;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.42,.15,.06),vec3(.055,.1,.16),smoothstep(0.,.32,y));c=mix(c,vec3(.008,.018,.045),smoothstep(.25,.9,y));vec2 q=v.xz/(y+.18)*1.4;float k=n(q+t*.012)*.55+n(q*2.3-t*.02)*.3+n(q*5.)*.15;c=mix(c,vec3(.13,.09,.1)+vec3(.3,.1,.03)*(1.-y)*(1.-y)*.6,smoothstep(.48,.8,k)*smoothstep(0.,.15,y)*.75);vec2 s=floor(v.xz/(y+.3)*170.);c+=step(.9975,h(s))*smoothstep(.2,.6,y)*(1.-smoothstep(.45,.6,k))*.7;float m=dot(v,normalize(vec3(.45,.5,.6)));c+=vec3(1.6,1.7,1.9)*smoothstep(.9985,.9989,m)+vec3(.16,.2,.28)*pow(max(m,0.),60.);gl_FragColor=vec4(c,1.);}`});
 sky=new T.Mesh(new T.SphereGeometry(150,32,16),sm);sky.frustumCulled=false;sky.renderOrder=-5;world.add(sky);
 // course rings and hidden lanterns
 P.forEach((p,i)=>{const o=new T.Mesh(new T.TorusGeometry(1.45,.07,10,40),new T.MeshBasicMaterial({fog:false}));o.position.set(...p);const q=P[(i+1)%P.length],pr=P[Math.max(0,i-1)];o.rotation.y=i===0||i===9?0:Math.atan2(q[0]-pr[0],q[2]-pr[2]);world.add(o);rings.push({o,p:V(...p)})});
 [[14,5.9,8],[52,14,38],[36,6.4,27],[42,5.4,11.4],[66,7.6,45],[11.2,5.4,22],[24,5.4,58],[66,5.8,23],[30,4.2,24],[74,.8,74],[6,.8,40],[40,.8,5]].forEach((p,i)=>{if((prog.lamps||[]).includes(i))return;const g=new T.Group();new Batch().add(M.dark,G3.cyl,0,-.15,0,.12,.04,.12).add(glow('#ffb347'),G3.ball,0,0,0,.09,.13,.09).add(M.dark,G3.cyl,0,.16,0,.12,.04,.12).build(g,false);g.position.set(...p);world.add(g);lanterns.push({g,i})});course.reset(true)}
function solidWide(x,z,w,d,y0,y1){const s={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0,y1,full:true,edge:true};solids.push(s);for(let c=Math.round(s.x0/CELL);c<=Math.round(s.x1/CELL);c++)for(let r=Math.round(s.z0/CELL);r<=Math.round(s.z1/CELL);r++){const k=c+','+r;(grid.get(k)||grid.set(k,[]).get(k)).push(s)}}

/* ---------- The timed course ---------- */
const MEDALS=[['Gold',60],['Silver',85],['Bronze',130]],fmt=s=>(s/60|0)+':'+(s%60).toFixed(1).padStart(4,'0');
const course={i:0,t:0,on:false,last:null,reset(all){this.on=false;this.i=0;this.t=0;if(all)this.last=null;this.paint()},
 paint(){rings.forEach((r,k)=>{const now=k===this.i,done=this.on&&k<this.i;r.o.visible=!done;r.o.material.color.copy(lin(now?'#ffd34a':'#5d6a72')).multiplyScalar(now?2.2:.7)})},
 back(){const r=this.on&&this.i>0?rings[this.i-1].p:V(40,RAD,71);me.p.copy(r);me.p.y=Math.max(RAD,r.y-.7);me.v.set(0,0,0);me.swing=me.zip=me.zipP=null;me.slide=0;me.stam=1;if(this.on){const n=rings[this.i].p;me.yaw=Math.atan2(me.p.x-n.x,me.p.z-n.z)}else me.yaw=0;me.pitch=0;if(mine()?.av)mine().av.last=null},
 tick(dt){racer.tick(dt);if(!rings.length)return;if(this.on)this.t+=dt;const r=rings[this.i];
  if(me.role==='s'&&Math.hypot(r.p.x-me.p.x,r.p.z-me.p.z)<2.1&&me.p.y>r.p.y-2.8&&me.p.y<r.p.y+6){FX.sparks(r.p,16,1);if(this.i===0){this.on=true;this.t=0;this.i=1;say('Go',.8);Snd.tone('triangle',520,1040,.25,.2)}
   else if(this.i===rings.length-1){const t=this.t,m=MEDALS.find(m=>t<=m[1]),b=prog.yard||0;if(!b||t<b){prog.yard=Math.round(t*10)/10;save();racer.save()}say(fmt(t)+(m?'. '+m[0]:'')+(!b||t<b?'. New best':''),4);stat('win');xp(m?[80,60,40][MEDALS.indexOf(m)]:25,'course');Snd.power();if(G.online)G.host?sys(mine().n+' finished in '+fmt(t)):Net.up?.send({t:'time',v:t});this.reset()}
   else{this.i++;Snd.tone('triangle',420+this.i*50,760+this.i*60,.18,.18)}this.paint()}
  rings.forEach((q,k)=>{if(k===this.i)q.o.scale.setScalar(1+Math.sin(clock*5)*.05);else q.o.scale.setScalar(1)});
  for(let k=lanterns.length-1;k>=0;k--){const l=lanterns[k];l.g.rotation.y=clock;if(l.g.position.distanceTo(me.p)<1.4){world.remove(l.g);lanterns.splice(k,1);prog.lamps=[...(prog.lamps||[]),l.i];stat('lamp');xp(15,'lantern '+prog.lamps.length+' of 12');Snd.tone('sine',700,1400,.3,.15)}}}};
let cricket=2;
function yardLight(dt){wind.value=calm?0:clock;moon.position.set(me.p.x+25,me.p.y+34,me.p.z+34);moon.target.position.copy(me.p);hemi.color.set(0x8fa6c8);hemi.groundColor.set(0x4a3522);hemi.intensity=.42+cfg.bright*.09;torch.intensity=.55;const l=[...lamps].sort((a,b)=>a.p.distanceToSquared(me.p)-b.p.distanceToSquared(me.p));pool.forEach((p,i)=>{p.position.copy(l[i].p);p.distance=34;p.color.set(0xffe2a8);p.intensity=1.2});if(sky)sky.position.copy(eye);
 if(watcher&&(watcher.t-=dt)<=0){watcher.t=rnd(6,14);const w=watcher.wins[Math.random()*watcher.wins.length|0];watcher.position.set(w[0]+rnd(-.3,.3),w[1]-.35,w[2]+.045);watcher.visible=Math.random()<.65}
 if((cricket-=dt)<=0){cricket=rnd(1.2,4);for(let i=0;i<4;i++)Snd.tone('triangle',4100,4200,.04,.018,i*.075,8000);if(Math.random()<.3)Snd.hiss(260,2.6,.07,1,0,420)}}
function yardLeave(){moon.visible=false;for(const p of pool)p.distance=15;hemi.groundColor.set(0x2a241c);watcher=sky=null;if(typeof racer!=='undefined')racer.gone()}
