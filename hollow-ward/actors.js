/* The survivors and the monster. Both drag themselves along on two long arms. */
const SUITS=['#c9a227','#b5382a','#3f7fa6','#6d9a3c','#8a55a8','#c8c6bd','#d06a1f','#2fa394'];
const actorMats={},glow=c=>actorMats['g'+c]??=new T.MeshBasicMaterial({color:lin(c).multiplyScalar(1.8),fog:false});
const cloth=c=>actorMats[c]??=std({...clothSet,color:lin(c),vertexColors:true,roughness:1,envMapIntensity:.7});
const HIDE=std({...skinSet,vertexColors:true,roughness:1,envMapIntensity:1}),GORE=std({color:lin('#4a0a0c'),roughness:.22,envMapIntensity:1.4}),BONE=std({color:lin('#cbb98d'),roughness:.38}),VOID=new T.MeshBasicMaterial({color:0}),RUBBER=std({color:lin('#15161a'),roughness:.42}),EYE=std({color:lin('#6f6448'),roughness:.08,envMapIntensity:.9}),LENS=c=>actorMats['l'+c]??=std({color:lin(c).multiplyScalar(.25),emissive:lin(c).multiplyScalar(.5),roughness:.05,envMapIntensity:3});
const FANG=new T.ConeGeometry(1,1,8,4);{const p=FANG.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i)+.5;p.setZ(i,p.getZ(i)+y*y*1.6)}FANG.computeVertexNormals()}
function teeth(b,n,r,y,z,up,seed){const R=rng(seed);for(let i=0;i<n;i++){const a=(i-(n-1)/2)*(2.5/n)+R()*.06,l=.045+R()*.05+(i%3===1?.03:0);b.add(BONE,FANG,Math.sin(a)*r,y+(up?l/2:-l/2),z-Math.cos(a)*r*1.15,.0095+R()*.004,l,.0095,up?0:Math.PI,(up?1:-1)*a,(R()-.5)*.35)}}
const lathe=p=>new T.LatheGeometry(p.map(([r,y])=>new T.Vector2(r,y)),14);
const RIB=new T.TorusGeometry(1,.09,6,14,Math.PI*1.25);
/* The Surgeon has an operating lamp where a face should be. Scuttle's head is on upside down. */
const KINDS=[{n:'Husk',sp:1,reach:0,pounce:4.5,sense:14,eye:1.55,sh:1.2,L:.98,tag:2.6},{n:'Surgeon',sp:.95,reach:.6,pounce:6,sense:9,eye:1.7,sh:1.32,L:1.12,tag:2.9},{n:'Scuttle',sp:1.07,reach:-.5,pounce:2.4,sense:18,eye:.72,sh:.3,L:.8,tag:1.5}];
function surgeonHead(){const h=new T.Group(),b=new Batch(),jaw=new T.Group(),j=new Batch();b.add(M.metal,G3.cyl,0,.12,-.02,.42,.13,.42,Math.PI/2,0,0).add(VOID,G3.cyl,0,.12,-.1,.37,.03,.37,Math.PI/2,0,0).add(M.metal,G3.cyl,0,.12,.12,.2,.2,.2,Math.PI/2,0,0);
 const lamp=new T.MeshBasicMaterial({color:lin('#fff3c4'),fog:false});for(let i=0;i<6;i++){const a=i*1.047;b.add(i===2?GORE:lamp,G3.ball,Math.cos(a)*.24,.12+Math.sin(a)*.24,-.12,.085,.085,.03).add(M.metal,G3.cyl,Math.cos(a)*.24,.12+Math.sin(a)*.24,-.11,.1,.03,.1,Math.PI/2,0,0)}
 b.add(BONE,G3.ball,0,.12,-.12,.11,.12,.05).add(VOID,G3.ball,0,.12,-.165,.06,.075,.02).add(glow('#ff2a12'),G3.ball,0,.12,-.185,.02,.02,.01).add(GORE,G3.ball,0,-.24,.03,.15,.13,.16).add(GORE,G3.ball,0,-.31,-.05,.16,.09,.17);
 teeth(b,15,.105,-.34,-.075,false,5);teeth(j,15,.1,-.02,-.115,true,6);b.build(h);j.build(jaw);jaw.add(Sculpt.mesh('jaw',HIDE,SHAPES.jaw));jaw.position.set(0,-.36,.02);h.add(jaw);h.jaw=jaw;return h}
function headOf(kind){if(kind===1)return surgeonHead();const h=monsterHead();if(kind===2){const g=new T.Group();h.rotation.z=Math.PI;h.scale.set(1.1,.85,1);g.add(h);g.jaw=h.jaw;return g}return h}
/* masks you unlock by surviving */
const MASKS=[['Gas mask',1],['Sackcloth',2],['Porcelain',3],['Welder',5],['Long beak',7],['Dead channel',10]];
function survivorHead(c,color,mask){const g=new T.Group(),b=new Batch(),L=LENS(color),e=glow(color);g.add(Sculpt.mesh('head'+mask,c,SHAPES['head'+mask]));
 const eyes=(x,y,z,r,m)=>{for(const s of [-1,1])b.add(m,G3.ball,s*x,y,z,r,r,r*.35)};if(mask===0)eyes(.081,.05,-.236,.046,L);if(mask===1)eyes(.075,.05,-.176,.012,e);if(mask===2)eyes(.062,.055,-.158,.011,e);if(mask===3)b.add(L,G3.box,0,.07,-.232,.2,.066,.008);if(mask===4)eyes(.091,.06,-.208,.039,L);if(mask===5)b.add(M.tv,plane,-.045,.055,-.2125,.29,.25,1,0,Math.PI,0);b.build(g);return g}
function monsterHead(){const h=new T.Group(),jaw=new T.Group(),b=new Batch(),j=new Batch();h.add(Sculpt.mesh('huskHead',HIDE,SHAPES.huskHead));jaw.add(Sculpt.mesh('jaw',HIDE,SHAPES.jaw));
 for(const s of [-1,1])b.add(VOID,G3.ball,s*.08,.075,-.128,.05,.054,.05).add(EYE,G3.ball,s*.077,.068,-.163,.021,.021,.021).add(glow('#ff2a12'),G3.ball,s*.0755,.067,-.1815,.0062,.0062,.004);
 teeth(b,17,.1,-.178,-.105,false,3);teeth(j,17,.095,-.02,-.115,true,4);for(let i=0;i<4;i++)b.add(GORE,G3.cyl,(i-1.5)*.05,-.25-(i%2)*.03,-.2+Math.abs(i-1.5)*.02,.0018,.13,.0018);
 b.build(h);j.build(jaw);jaw.position.set(0,-.22,.02);jaw.rotation.x=-.35;h.add(jaw);h.jaw=jaw;return h}
const JOINT=new T.SphereGeometry(1,16,12);JOINT.setAttribute('color',new T.Float32BufferAttribute(Array(JOINT.attributes.position.count*3).fill(.45),3));
const APRON=std({...clothSet,color:lin('#cfc8b4'),vertexColors:true,roughness:.8,side:T.DoubleSide});
function makeAvatar(role,color,own,kind=0,mask=0){const mon=role==='m',K=KINDS[kind],legs=[],root=new T.Group(),b=new Batch(),c=cloth(color),skin=mon?HIDE:c;let head;
 if(mon&&kind===2){
  root.add(Sculpt.mesh('crawler',HIDE,SHAPES.crawler));for(const s of [-1,1])for(let i=0;i<3;i++){const g=new T.Group(),m=Sculpt.mesh('leg',HIDE,SHAPES.leg);m.position.set(s*.16,.1,0);if(s<0)m.rotation.y=Math.PI;g.add(m);g.position.set(0,.1,-.12+i*.26);g.s=s;g.i=i;root.add(g);legs.push(g)}
  head=headOf(2);head.position.set(0,.3,-.72);root.add(head);
 }else if(mon){
  root.add(Sculpt.mesh('husk',HIDE,SHAPES.husk));if(kind===1)root.add(Sculpt.mesh('apron',APRON,SHAPES.apron));
  head=headOf(kind);head.position.set(0,kind===1?1.86:1.72,-.33);head.scale.setScalar(1.15);root.add(head);
 }else{
  root.add(Sculpt.mesh('suit',c,SHAPES.suit));
  head=survivorHead(c,color,mask);
  head.position.set(0,.74,0);root.add(head)}
 const tails=[];for(let i=0;i<5;i++){const g=new T.Group();new Batch().add(mon?GORE:RUBBER,G3.cyl,0,-.17,0,.022+(i%2)*.012,.36+(i%3)*.1,.022).build(g);g.position.set(Math.cos(i*1.25)*.09,-.12,Math.sin(i*1.25)*.09);root.add(g);tails.push(g)}
 b.build(root);scene.add(root);
 const L=mon?K.L:.64,thick=mon?.041:.068,arms=[-1,1].map(s=>{const seg=n=>{const o=Sculpt.mesh(n+L,skin,()=>SHAPES[n](L));o.castShadow=!own;scene.add(o);return o},hand=new T.Group(),hm=mon?Sculpt.mesh('claw'+(kind===1),HIDE,()=>SHAPES.claw(kind===1)):Sculpt.mesh('glove',c,SHAPES.glove);if(s<0)hm.scale.x=1;else hm.scale.x=-1;hand.add(hm);const el=new T.Mesh(JOINT,skin);el.scale.setScalar(thick*1.06);scene.add(hand,el);return{s,up:seg(mon?'armUp':'sleeveUp'),fo:seg(mon?'armFo':'sleeveFo'),el,hand,tip:V()}});
 const tag=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,fog:false}));tag.position.y=mon?K.tag:1.42;tag.scale.set(1.9,.71,1);root.add(tag);
 const mark=new T.Sprite(senseMat);mark.scale.set(1.3,1.3,1);mark.position.y=.4;mark.visible=false;mark.renderOrder=9;root.add(mark);
 if(own){for(const o of root.children)o.visible=false}
 return{role,color,own,kind,legs,sh:mon?K.sh:.34,root,head,arms,tails,tag,mark,L,ph:0,swipe:0,last:null,free(){scene.remove(root);tag.material.map?.dispose();tag.material.dispose();for(const a of arms)scene.remove(a.up,a.fo,a.el,a.hand)}}}
const senseMat=new T.SpriteMaterial({map:canvasTex(128,128,g=>{const q=g.createRadialGradient(64,64,4,64,64,62);q.addColorStop(0,'rgba(255,70,40,.95)');q.addColorStop(.35,'rgba(255,20,10,.5)');q.addColorStop(1,'rgba(255,0,0,0)');g.fillStyle=q;g.fillRect(0,0,128,128)}),transparent:true,depthTest:false,depthWrite:false,fog:false});
function nameTag(av,name,friend,mon){const m=av.tag.material;m.map?.dispose();m.map=canvasTex(512,192,g=>{g.textAlign='center';g.lineWidth=12;g.strokeStyle='rgba(0,0,0,.85)';if(friend){g.font='bold 50px "Special Elite",monospace';g.fillStyle='#6dff9c';g.strokeText('FRIENDS',256,58);g.fillText('FRIENDS',256,58)}g.font='bold 62px "Special Elite",monospace';g.fillStyle=mon?'#ff5a45':'#f0ead8';g.strokeText(name,256,138,490);g.fillText(name,256,138,490)});m.needsUpdate=true}
const UP=V(0,1,0),t1=V(),t2=V(),t3=V();
function stretch(o,a,b){t1.subVectors(b,a);const l=t1.length()||.001;o.position.addVectors(a,b).multiplyScalar(.5);o.scale.set(1,l,1);o.quaternion.setFromUnitVectors(UP,t1.divideScalar(l))}
/* e needs: p, yaw, pitch, climbing, ground */
function pose(e,dt,t,eye){const a=e.av,mon=a.role==='m',f=V(-Math.sin(e.yaw),0,-Math.cos(e.yaw)),r=V(-f.z,0,f.x),p=e.rp;
 a.last??=p.clone();const v=t3.subVectors(p,a.last).divideScalar(Math.max(dt,.001)).clone();a.last.copy(p);const flat=Math.hypot(v.x,v.z),sp=Math.min(8,flat+(e.climbing?Math.abs(v.y):0));a.ph+=sp*dt*(mon?1.5:2.3);a.swipe=Math.max(0,a.swipe-dt*2.4);
 const bob=Math.abs(Math.sin(a.ph))*.09*Math.min(1,sp/3);a.root.position.set(p.x,p.y+bob-(e.slid?.3:0),p.z);a.root.rotation.set(e.slid?.9:mon?-.16-sp*.02:-sp*.03,e.yaw,Math.sin(a.ph)*.08*Math.min(1,sp/3),'YXZ');
 a.head.rotation.set(clamp(e.pitch,-.7,.7)+(mon?.12:0),Math.sin(t*.7)*.12,mon?Math.sin(t*1.3)*.16+(Math.sin(t*9)>.96?.35:0):0);if(a.head.jaw)a.head.jaw.rotation.x=-.2-a.swipe*.8-Math.max(0,Math.sin(t*1.7))*.25;
 a.legs.forEach(g=>{const c=a.ph*1.6+g.i*2.1+(g.s>0?Math.PI:0),k=Math.min(1,sp/2);g.rotation.set(0,Math.sin(c)*.4*k,g.s*Math.max(0,Math.cos(c))*.3*k)});a.tails.forEach((g,i)=>g.rotation.set(sp*.12+Math.sin(t*2+i)*.15,0,Math.sin(t*1.6+i*2)*.2));
 if(e.emT>0)emoteBody(e,a.root,t);
 const mv=flat>.4?V(v.x/flat,0,v.z/flat):f;
 for(const m of a.arms){const sh=a.own?eye.clone().addScaledVector(r,m.s*.36).addScaledVector(f,-.05).add(V(0,-.38,0)):p.clone().addScaledVector(r,m.s*(mon?.36:.3)).add(V(0,a.sh+bob,0)),c=a.ph+(m.s>0?Math.PI:0),k=Math.min(1,sp/2.5),to=p.clone().addScaledVector(r,m.s*(a.own?(mon?.4:.3):mon?.62:.5));
  if(e.swing)to.copy(e.swing).addScaledVector(r,m.s*.24);
  else if(e.climbing)to.addScaledVector(f,.55).add(V(0,.75+Math.cos(c)*.4+(a.sh>1?.8:0),0));
  else if(!e.ground)to.addScaledVector(f,.5).add(V(0,.7+(a.sh>1?.8:0),0));
  else to.addScaledVector(f,a.own?(mon?1.25:.95):.45).addScaledVector(mv,Math.cos(c)*(a.own?.3:.55)*k).add(V(0,-.44+Math.max(0,-Math.sin(c))*.42*k+(a.own?(a.sh>1?1.3:.72):0),0));
  if(a.swipe>0){const q=Math.sin(a.swipe*Math.PI);to.lerp(sh.clone().addScaledVector(f,1.5).addScaledVector(r,-m.s*(.5-a.swipe)*1.2).add(V(0,.1+a.swipe*.5,0)),q)}
  if(a.own&&e.plant&&e.plant[m.s>0?1:0])to.copy(e.plant[m.s>0?1:0]);
  if(e.emT>0)emoteHand(e,m,to,r,f,t);
  if(a.own&&VR.on&&VR.h[m.s>0?1:0]&&a.swipe<=0){const H=VR.h[m.s>0?1:0],an=VR.hold?.[m.s>0?1:0];m.tip.copy(an?an.p:H.w);to.copy(m.tip)}
  if(!a.init)m.tip.copy(to);m.tip.lerp(to,Math.min(1,20*dt));
  const d=t2.subVectors(m.tip,sh),max=a.L*1.97;if(d.length()>max)m.tip.copy(sh).addScaledVector(d.normalize(),max);
  const half=sh.distanceTo(m.tip)/2,bend=Math.sqrt(Math.max(0,a.L*a.L-half*half)),pole=r.clone().multiplyScalar(m.s*.85).addScaledVector(f,-.25).add(V(0,mon?.75:.25,0));const ax=t1.subVectors(m.tip,sh).normalize();pole.addScaledVector(ax,-pole.dot(ax)).normalize();
  const el=sh.clone().add(m.tip).multiplyScalar(.5).addScaledVector(pole,bend);stretch(m.up,el,sh);stretch(m.fo,m.tip,el);m.el.position.copy(el);m.hand.position.copy(m.tip);m.hand.rotation.set(e.climbing?1.3:a.swipe>0?.4:0,e.yaw,0,'YXZ')}
 a.init=true;return bob}
