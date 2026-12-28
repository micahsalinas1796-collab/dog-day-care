/* The survivors and the monster. Both drag themselves along on two long arms. */
const SUITS=['#c9a227','#b5382a','#3f7fa6','#6d9a3c','#8a55a8','#c8c6bd','#d06a1f','#2fa394'];
const actorMats={},glow=c=>actorMats['g'+c]??=new T.MeshBasicMaterial({color:lin(c),fog:false});
const cloth=c=>actorMats[c]??=new T.MeshPhongMaterial({map:skinTex,color:lin(c),bumpMap:skinTex,bumpScale:.02,specular:0x222222,shininess:14});
const HIDE=new T.MeshPhongMaterial({map:skinTex,color:lin('#b7a896'),bumpMap:skinTex,bumpScale:.014,specular:0x4a3a34,shininess:30}),GORE=new T.MeshPhongMaterial({color:lin('#3b0a0a'),specular:0x994444,shininess:80}),BONE=new T.MeshPhongMaterial({color:lin('#cfbf93'),specular:0x555544,shininess:40}),VOID=new T.MeshBasicMaterial({color:0x000000}),RUBBER=new T.MeshPhongMaterial({color:lin('#15161a'),specular:0x555555,shininess:40});
const lathe=p=>new T.LatheGeometry(p.map(([r,y])=>new T.Vector2(r,y)),14);
const RIB=new T.TorusGeometry(1,.09,6,14,Math.PI*1.25);
/* The Surgeon has an operating lamp where a face should be. Scuttle's head is on upside down. */
const KINDS=[{n:'Husk',sp:1,reach:0,pounce:4.5,sense:14,eye:1.55,sh:1.2,L:.98,tag:2.6},{n:'Surgeon',sp:.95,reach:.6,pounce:6,sense:9,eye:1.7,sh:1.32,L:1.12,tag:2.9},{n:'Scuttle',sp:1.07,reach:-.5,pounce:2.4,sense:18,eye:.72,sh:.3,L:.8,tag:1.5}];
function surgeonHead(){const h=new T.Group(),b=new Batch(),jaw=new T.Group(),j=new Batch();b.add(M.metal,G3.cyl,0,.12,-.02,.42,.13,.42,Math.PI/2,0,0).add(VOID,G3.cyl,0,.12,-.1,.37,.03,.37,Math.PI/2,0,0).add(M.metal,G3.cyl,0,.12,.12,.2,.2,.2,Math.PI/2,0,0);
 const lamp=new T.MeshBasicMaterial({color:lin('#fff3c4'),fog:false});for(let i=0;i<6;i++){const a=i*1.047;b.add(i===2?GORE:lamp,G3.ball,Math.cos(a)*.24,.12+Math.sin(a)*.24,-.12,.085,.085,.03).add(M.metal,G3.cyl,Math.cos(a)*.24,.12+Math.sin(a)*.24,-.11,.1,.03,.1,Math.PI/2,0,0)}
 b.add(HIDE,G3.ball,0,.12,-.12,.11,.12,.05).add(VOID,G3.ball,0,.12,-.165,.06,.075,.02).add(glow('#ff2a12'),G3.ball,0,.12,-.185,.02,.02,.01).add(HIDE,G3.ball,0,-.26,.02,.2,.15,.2).add(GORE,G3.ball,0,-.31,-.05,.16,.09,.17);
 for(let i=0;i<9;i++){const a=(i-4)*.3;b.add(BONE,G3.cone,Math.sin(a)*.15,-.37,-.05-Math.cos(a)*.16,.018,.13+(i%2)*.06,.018,Math.PI,0,0);j.add(M.metal,G3.cone,Math.sin(a)*.14,.03,-.08-Math.cos(a)*.16,.014,.14+(i%2)*.05,.014)}
 j.add(HIDE,G3.ball,0,-.07,-.08,.17,.08,.2).add(GORE,G3.ball,0,-.02,-.08,.14,.05,.17);b.build(h);j.build(jaw);jaw.position.set(0,-.36,.02);h.add(jaw);h.jaw=jaw;return h}
function headOf(kind){if(kind===1)return surgeonHead();const h=monsterHead();if(kind===2){const g=new T.Group();h.rotation.z=Math.PI;h.scale.set(1.1,.85,1);g.add(h);g.jaw=h.jaw;return g}return h}
/* masks you unlock by surviving */
const MASKS=[['Gas mask',1],['Sackcloth',2],['Porcelain',3],['Welder',5],['Long beak',7],['Dead channel',10]];
function survivorHead(c,color,mask){const g=new T.Group(),b=new Batch(),eye=glow(color),eyes=(x,y,z,r)=>{for(const s of [-1,1])b.add(eye,G3.ball,s*x,y,z,r,r,r*.4)};
 if(mask===1){b.add(M.sheet,G3.ball,0,.03,0,.27,.31,.28).add(M.sheet,G3.cyl,0,-.22,.02,.2,.12,.19).add(RUBBER,G3.cyl,0,-.2,.02,.215,.03,.2);eyes(.1,.06,-.255,.045);for(let i=0;i<7;i++)b.add(RUBBER,G3.box,(i-3)*.035,-.09+Math.abs(i-3)*.012,-.262,.008,.06,.01)}
 else if(mask===2){b.add(c,G3.ball,0,.03,.06,.26,.3,.26).add(BONE,G3.ball,0,.01,-.06,.22,.28,.2);for(const s of [-1,1])b.add(VOID,G3.ball,s*.085,.05,-.235,.045,.03,.03).add(GORE,G3.box,s*.085,-.07,-.225,.01,.16,.02,.2);eyes(.085,.05,-.262,.014);b.add(GORE,G3.ball,0,-.12,-.225,.05,.014,.02)}
 else if(mask===3){b.add(c,G3.ball,0,.03,.05,.25,.29,.26).add(M.dark,G3.box,0,0,-.13,.44,.5,.26).add(M.metal,G3.box,0,.08,-.27,.34,.13,.03).add(eye,G3.box,0,.08,-.29,.28,.05,.01).add(M.metal,G3.cyl,0,.12,0,.29,.06,.29)}
 else if(mask===4){b.add(c,G3.ball,0,.03,.05,.25,.29,.26).add(RUBBER,G3.ball,0,0,-.05,.22,.25,.21).add(BONE,G3.cone,0,-.08,-.42,.12,.55,.1,-1.8,0,0);eyes(.1,.07,-.225,.05);b.add(RUBBER,G3.cyl,0,.25,.02,.36,.03,.36).add(RUBBER,G3.cyl,0,.34,.02,.2,.18,.2)}
 else if(mask===5){b.add(c,G3.cyl,0,-.2,.02,.14,.14,.14).add(M.dark,G3.box,0,.05,0,.6,.48,.46).add(M.tv,plane,0,.05,-.235,.5,.38,1,0,Math.PI,0);for(const s of [-1,1])b.add(M.metal,G3.cyl,s*.12,.42,0,.01,.4,.01,0,0,-s*.5)}
 else b.add(c,G3.ball,0,.02,.03,.25,.29,.27).add(RUBBER,G3.ball,0,-.01,-.06,.21,.24,.21).add(RUBBER,G3.cyl,0,-.15,-.25,.075,.16,.075,1.2,0,0).add(M.metal,G3.cyl,0,-.19,-.34,.085,.05,.085,1.2,0,0).add(M.metal,G3.cyl,-.1,.05,-.23,.085,.07,.085,Math.PI/2,.25,0).add(M.metal,G3.cyl,.1,.05,-.23,.085,.07,.085,Math.PI/2,-.25,0).add(eye,G3.cyl,-.105,.05,-.262,.062,.02,.062,Math.PI/2,.25,0).add(eye,G3.cyl,.105,.05,-.262,.062,.02,.062,Math.PI/2,-.25,0);
 b.build(g);return g}
function monsterHead(){const h=new T.Group(),b=new Batch(),jaw=new T.Group(),j=new Batch();
 b.add(HIDE,G3.ball,0,.12,.04,.25,.34,.3).add(HIDE,G3.ball,0,-.08,-.12,.19,.16,.18).add(GORE,G3.ball,0,-.18,-.08,.17,.1,.18);
 for(const s of [-1,1])b.add(VOID,G3.ball,s*.105,.1,-.2,.078,.1,.08).add(glow('#ff2a12'),G3.ball,s*.105,.095,-.268,.02,.02,.016).add(HIDE,G3.ball,s*.11,.2,-.17,.1,.022,.06,0,0,-s*.35).add(GORE,G3.ball,s*.17,-.1,-.17,.05,.12,.05,0,0,s*.3);
 for(const s of [-1,1])b.add(VOID,G3.ball,s*.022,-.03,-.285,.011,.045,.02,0,0,s*.25);
 for(let i=0;i<9;i++){const a=(i-4)*.3,l=.1+(i%2)*.07;b.add(BONE,G3.cone,Math.sin(a)*.16,-.2-l/2,-.1-Math.cos(a)*.17,.021,l,.021,Math.PI,0,0)}
 j.add(HIDE,G3.ball,0,-.07,-.12,.17,.07,.2).add(GORE,G3.ball,0,-.02,-.12,.14,.05,.17);
 for(let i=0;i<9;i++){const a=(i-4)*.3,l=.09+((i+1)%2)*.07;j.add(BONE,G3.cone,Math.sin(a)*.145,l/2-.03,-.12-Math.cos(a)*.17,.019,l,.019)}
 for(const s of [-1,1])j.add(GORE,G3.cyl,s*.16,.1,-.03,.018,.3,.018,.15,0,0);
 b.build(h);j.build(jaw);jaw.position.set(0,-.22,.02);jaw.rotation.x=-.35;h.add(jaw);h.jaw=jaw;return h}
function makeAvatar(role,color,own,kind=0,mask=0){const mon=role==='m',K=KINDS[kind],legs=[],root=new T.Group(),b=new Batch(),c=cloth(color),skin=mon?HIDE:c;let head;
 if(mon&&kind===2){
  b.add(HIDE,lathe([[.03,-.55],[.16,-.35],[.24,0],[.28,.3],[.2,.5],[.08,.6]]),0,.12,0,1,1,.8,-Math.PI/2+.15,0,0);for(let i=0;i<7;i++)b.add(BONE,G3.cone,0,.36,-.35+i*.14,.03,.2,.03,.4,0,0);for(let i=0;i<5;i++)b.add(HIDE,RIB,0,.12,-.3+i*.12,.25,.25,.3,0,0,-Math.PI*1.125);
  for(const s of [-1,1])for(let i=0;i<3;i++){const g=new T.Group();new Batch().add(HIDE,G3.cyl,s*.36,.24,0,.04,.86,.04,0,0,-s*1.05).add(HIDE,G3.cyl,s*.86,.02,0,.032,.98,.032,0,0,s*.35).add(BONE,G3.cone,s*1.02,-.5,0,.03,.24,.03,Math.PI,0,0).build(g);g.position.set(0,.1,-.12+i*.26);g.s=s;g.i=i;root.add(g);legs.push(g)}
  head=headOf(2);head.position.set(0,.3,-.72);root.add(head);
 }else if(mon){
  b.add(HIDE,lathe([[.03,-.2],[.12,.05],[.15,.35],[.24,.7],[.33,1.05],[.3,1.28],[.09,1.42]]),0,0,.05,1,1,.72);
  for(let i=0;i<6;i++)b.add(HIDE,RIB,0,.55+i*.115,-.02,.2+i*.025,.2+i*.025,.3,Math.PI/2+.25,0,-Math.PI*1.125);
  for(let i=0;i<8;i++)b.add(BONE,G3.cone,0,.35+i*.14,.24+Math.sin(i*.45)*.05,.035,.2+i*.012,.035,1.9,0,0);
  b.add(GORE,G3.ball,0,.45,-.08,.13,.22,.1).add(HIDE,G3.cyl,0,1.5,-.12,.07,.42,.07,-.75,0,0);
  if(kind===1)b.add(M.sheet,lathe([[.36,-.05],[.33,.3],[.34,.8],[.37,1.15],[.2,1.3]]),0,0,.03,1,1,.8).add(GORE,G3.ball,.05,.6,-.265,.17,.3,.03).add(GORE,G3.ball,-.12,.25,-.255,.08,.2,.03).add(M.dark,G3.cyl,0,.85,.03,.355,.05,.28);
  head=headOf(kind);head.position.set(0,kind===1?1.86:1.72,-.33);head.scale.setScalar(1.15);root.add(head);
 }else{
  b.add(c,lathe([[.02,-.34],[.13,-.2],[.2,0],[.27,.18],[.3,.34],[.2,.46],[.1,.52]]),0,0,0,1,1,.8);
  b.add(RUBBER,G3.cyl,0,.02,0,.225,.06,.185).add(RUBBER,G3.cyl,0,.2,.28,.1,.42,.1).add(RUBBER,G3.box,.1,.25,-.02,.05,.55,.5,0,0,.18);
  head=survivorHead(c,color,mask);
  head.position.set(0,.74,0);root.add(head)}
 const tails=[];for(let i=0;i<5;i++){const g=new T.Group();new Batch().add(mon?GORE:RUBBER,G3.cyl,0,-.17,0,.022+(i%2)*.012,.36+(i%3)*.1,.022).build(g);g.position.set(Math.cos(i*1.25)*.09,-.12,Math.sin(i*1.25)*.09);root.add(g);tails.push(g)}
 b.build(root);scene.add(root);
 const L=mon?K.L:.64,thick=mon?.062:.075,armGeo=new T.CylinderGeometry(thick*.75,thick,1,9),arms=[-1,1].map(s=>{const seg=()=>{const o=new T.Mesh(armGeo,skin);o.castShadow=!own;scene.add(o);return o},hand=new T.Group(),h=new Batch(),f=mon?4:3;
  h.add(mon?HIDE:RUBBER,G3.ball,0,0,0,.09,.05,.11);for(let i=0;i<f;i++){const a=(i-(f-1)/2)*.42;if(mon)h.add(HIDE,G3.cyl,Math.sin(a)*.14,.03,-.12-Math.cos(a)*.04,.018,.2,.018,-1.4,-a,0).add(kind===1?M.metal:BONE,G3.cone,Math.sin(a)*.25,-.03,-.28-(kind===1?.08:0),.02,kind===1?.46:.26,.02,-1.95,-a,0);else h.add(RUBBER,G3.cyl,Math.sin(a)*.13,0,-.14,.026,.15,.026,-1.65,-a,0)}
  h.add(RUBBER,G3.ball,-s*.09,0,-.03,.055,.03,.03);h.build(hand);const el=new T.Mesh(G3.ball,skin);el.scale.setScalar(thick*1.15);scene.add(hand,el);return{s,up:seg(),fo:seg(),el,hand,tip:V()}});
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
 const mv=flat>.4?V(v.x/flat,0,v.z/flat):f;
 for(const m of a.arms){const sh=a.own?eye.clone().addScaledVector(r,m.s*.36).addScaledVector(f,-.05).add(V(0,-.38,0)):p.clone().addScaledVector(r,m.s*(mon?.36:.3)).add(V(0,a.sh+bob,0)),c=a.ph+(m.s>0?Math.PI:0),k=Math.min(1,sp/2.5),to=p.clone().addScaledVector(r,m.s*(a.own?(mon?.4:.3):mon?.62:.5));
  if(e.swing)to.copy(e.swing).addScaledVector(r,m.s*.24);
  else if(e.climbing)to.addScaledVector(f,.55).add(V(0,.75+Math.cos(c)*.4+(a.sh>1?.8:0),0));
  else if(!e.ground)to.addScaledVector(f,.5).add(V(0,.7+(a.sh>1?.8:0),0));
  else to.addScaledVector(f,a.own?(mon?1.25:.95):.45).addScaledVector(mv,Math.cos(c)*(a.own?.3:.55)*k).add(V(0,-.44+Math.max(0,-Math.sin(c))*.42*k+(a.own?(a.sh>1?1.3:.72):0),0));
  if(a.swipe>0){const q=Math.sin(a.swipe*Math.PI);to.lerp(sh.clone().addScaledVector(f,1.5).addScaledVector(r,-m.s*(.5-a.swipe)*1.2).add(V(0,.1+a.swipe*.5,0)),q)}
  if(a.own&&VR.on&&VR.h[m.s>0?1:0]&&a.swipe<=0){const H=VR.h[m.s>0?1:0],an=VR.hold?.[m.s>0?1:0];m.tip.copy(an?an.p:H.w);to.copy(m.tip)}
  if(!a.init)m.tip.copy(to);m.tip.lerp(to,Math.min(1,20*dt));
  const d=t2.subVectors(m.tip,sh),max=a.L*1.97;if(d.length()>max)m.tip.copy(sh).addScaledVector(d.normalize(),max);
  const half=sh.distanceTo(m.tip)/2,bend=Math.sqrt(Math.max(0,a.L*a.L-half*half)),pole=r.clone().multiplyScalar(m.s*.85).addScaledVector(f,-.25).add(V(0,mon?.75:.25,0));const ax=t1.subVectors(m.tip,sh).normalize();pole.addScaledVector(ax,-pole.dot(ax)).normalize();
  const el=sh.clone().add(m.tip).multiplyScalar(.5).addScaledVector(pole,bend);stretch(m.up,el,sh);stretch(m.fo,m.tip,el);m.el.position.copy(el);m.hand.position.copy(m.tip);m.hand.rotation.set(e.climbing?1.3:a.swipe>0?.4:0,e.yaw,0,'YXZ')}
 a.init=true;return bob}
