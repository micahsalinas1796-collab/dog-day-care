/* Headsets (Quest and others, through the browser). Your real arms move you: push off the floor and walls, squeeze to hold on. */
const VR={on:false,yaw:0,h:[],msg:'',ok:false,rel:[],snap:0,vel:V(),
 async init(){try{this.ok=!!navigator.xr&&await navigator.xr.isSessionSupported('immersive-vr')}catch{}for(const b of document.querySelectorAll('.vrb'))b.hidden=!this.ok},
 async start(){if(!this.ok)return;let s;try{s=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']})}catch{feed('','VR did not start');return}
  Snd.wake();gl.xr.enabled=true;gl.xr.setReferenceSpaceType('local');await gl.xr.setSession(s);s.addEventListener('end',()=>this.end());if(!G.on)hostGame(false);paused=false;show('');this.on=true;torch.castShadow=false;this.yaw=me.yaw;this.last=null;this.hold=[null,null];board.visible=veil.visible=true},
 end(){this.on=false;gl.xr.enabled=false;board.visible=veil.visible=msgP.visible=false;rig.position.set(0,0,0);rig.rotation.set(0,0,0);W=0;torch.castShadow=quality>.8;me.vrHeld=false;inp.gx=inp.gy=0;inp.gclimb=inp.guse=false;if(G.on)pause(true)},
 /* solid thing at this point? */
 hit(p,r){if(p.y<r)return true;for(const s of near(p))if(!(s.bar&&me.slide>0)&&p.x>s.x0-r&&p.x<s.x1+r&&p.y>s.y0-r&&p.y<s.y1+r&&p.z>s.z0-r&&p.z<s.z1+r)return true;return false},
 /* before the rules run: read the headset and hands */
 read(dt,fr){if(!this.on||!fr)return;const ref=gl.xr.getReferenceSpace(),vp=ref&&fr.getViewerPose(ref);if(!vp)return;const o=vp.transform.position,q=vp.transform.orientation,e=new T.Euler().setFromQuaternion(new T.Quaternion(q.x,q.y,q.z,q.w),'YXZ');
  const c=Math.cos(this.yaw),s=Math.sin(this.yaw),rot=(x,z)=>[x*c+z*s,z*c-x*s];
  if(this.last&&mine()?.st==='a'&&me.hide==null){const [dx,dz]=rot(o.x-this.last.x,o.z-this.last.z);if(Math.hypot(dx,dz)<.4){me.p.x+=dx;me.p.z+=dz;collide(me)}}this.last={x:o.x,y:o.y,z:o.z};
  me.yaw=this.yaw+e.y;me.pitch=e.x;const K=me.role==='m'?KINDS[G.kind].eye:.75,crouch=clamp(o.y,-.6,.4);if(me.role==='s'&&o.y<-.42&&me.ground)me.slide=Math.max(me.slide,.12);
  const [hx,hz]=rot(o.x,o.z),base=V(me.p.x-hx,me.p.y+K-(o.y-crouch),me.p.z-hz);rig.position.copy(base);rig.rotation.set(0,this.yaw,0);
  let n=0;const mv=V(),busy=paused||mine()?.st!=='a'||me.frozen>0||me.hide!=null||scare>0;inp.gclimb=inp.guse=false;inp.gx=inp.gy=0;
  for(const src of fr.session.inputSources){const i=src.handedness==='right'?1:src.handedness==='left'?0:-1;if(i<0||!src.gripSpace)continue;const gp=fr.getPose(src.gripSpace,ref);if(!gp)continue;const P=gp.transform.position,p={x:o.x+(P.x-o.x)*1.5,y:o.y+(P.y-o.y)*1.5,z:o.z+(P.z-o.z)*1.5},r=gp.transform.orientation,[x,z]=rot(p.x,p.z),w=V(base.x+x,base.y+p.y,base.z+z);
   const H=this.h[i]??={w:V(),q:new T.Quaternion(),prev:[]};H.w.copy(w);H.q.setFromEuler(new T.Euler(0,this.yaw,0)).multiply(new T.Quaternion(r.x,r.y,r.z,r.w));H.src=src;const g=src.gamepad,b=k=>!!(g?.buttons[k]?.pressed),was=H.prev,hit=k=>b(k)&&!was[k];
   const grip=b(1);let a=this.hold[i];const touching=!this.walk&&this.hit(w,.05);
   if(busy)a=null;else if(!a){let bar=null;if(grip&&me.role==='s')for(const s of swings){const d=Math.hypot(w.y-SWING_Y,s.alongZ?w.x-s.x:w.z-s.z);if(d<.4&&Math.abs(s.alongZ?w.z-s.z:w.x-s.x)<1.8)bar=s}
     if(touching||bar||grip&&this.hit(w,.22)&&(me.role==='m'||me.stam>.05)){a={p:w.clone(),grip,bar};pulse(src,.35,25);if(bar)me.trick('Swing');else Snd.step(.12,me.role==='m')}}
   else if(a.grip?!grip||me.stam<=0&&!a.bar:!touching)a=null;
   this.hold[i]=a;if(a){const d=a.p.clone().sub(w);if(d.length()>1.2)this.hold[i]=null;else{mv.add(d);n++;if(a.grip&&!a.bar&&!me.ground&&me.role==='s')me.stam=Math.max(0,me.stam-dt/8)}}
   if(!busy){const ax=g?.axes||[],X=Math.abs(ax[2]||0)>.18?ax[2]:0,Y=Math.abs(ax[3]||0)>.18?ax[3]:0;
    if(i===0){inp.gx=X;inp.gy=Y;this.walk=!!(X||Y);if(b(0)&&me.role==='s')inp.guse=true;if(hit(4))itemPress()}
    else{this.snap-=dt;if(Math.abs(X)>.6&&this.snap<=0){this.snap=.35;this.yaw-=Math.sign(X)*Math.PI/6}if(me.role==='m'){if(hit(0))doClaw();if(hit(4))doPounce();if(hit(5))doSense()}else{if(b(0))inp.guse=true;if(hit(4))inp.jump=.15;if(hit(5))inp.slide=.18}}}
   H.prev=g?g.buttons.map(k=>k.pressed):[]}
  if(n){mv.divideScalar(n);const before=me.p.clone();const st=Math.max(1,Math.ceil(mv.length()/.2));for(let i=0;i<st;i++){me.p.addScaledVector(mv,1/st);collide(me)}const v=me.p.clone().sub(before).divideScalar(Math.max(dt,.004));this.vel.lerp(v,.35);me.v.copy(this.vel);me.vrHeld=true}
  else if(me.vrHeld){me.vrHeld=false;const v=this.vel.clone().multiplyScalar(1.25);if(v.length()>10)v.setLength(10);me.v.copy(v);if(v.length()>5)me.trick('Launch');this.vel.set(0,0,0)}},
 /* after the rules run: put the head where the body ended up */
 place(dt){const o=this.last;if(!o)return;const c=Math.cos(this.yaw),s=Math.sin(this.yaw),K=me.role==='m'?KINDS[G.kind].eye:.75,b=mine()?.st==='e'?eye:me.p;const y=mine()?.st==='e'?eye.y:me.p.y+K;
  const old=rig.position.clone();rig.position.set(b.x-(o.x*c+o.z*s),y-(o.y-clamp(o.y,-.6,.4)),b.z-(o.z*c-o.x*s));const d=rig.position.clone().sub(old);for(const h of this.h)h?.w.add(d);
  veilM.opacity=clamp(+$('black').style.opacity||0,0,1);redM.opacity=clamp((+$('red').style.opacity||0)*.35,0,.4);
  if((this.bt=(this.bt||0)-dt)<=0){this.bt=.25;drawBoard()}if(this.h[0]){board.position.copy(this.h[0].w);board.quaternion.copy(this.h[0].q);board.translateY(.05);board.translateZ(.1);board.rotateX(-1.1)}
  msgP.visible=sayT>0}};
function pulse(src,k,ms){try{src.gamepad?.hapticActuators?.[0]?.pulse(k,ms)}catch{}}
const boardC=document.createElement('canvas');boardC.width=512;boardC.height=256;const boardT=new T.CanvasTexture(boardC),board=new T.Mesh(plane,new T.MeshBasicMaterial({map:boardT,fog:false}));board.scale.set(.2,.1,1);board.visible=false;scene.add(board);
function drawBoard(){const g=boardC.getContext('2d');g.fillStyle='#0a0f0c';g.fillRect(0,0,512,256);g.fillStyle='#e9dfc4';g.font='bold 84px monospace';g.fillText($('clock').textContent,24,92);g.font='34px monospace';g.fillText($('goal').textContent.slice(0,24),24,146);g.fillStyle='#9fb08d';g.fillText(me.role==='m'?'Trigger: claw':me.item?'X: use '+ITEM[me.item].toLowerCase():me.nb>=0?'Hold trigger: fix':nearLocker()>=0?'Trigger: hide':'',24,196);g.fillStyle='#c22';g.fillRect(24,220,464*me.stam,14);boardT.needsUpdate=true}
const veilM=new T.MeshBasicMaterial({color:0,transparent:true,opacity:0,depthTest:false,depthWrite:false,fog:false}),veil=new T.Mesh(plane,veilM);veil.position.z=-.12;veil.scale.setScalar(2);veil.renderOrder=20;veil.visible=false;cam.add(veil);
const redM=new T.MeshBasicMaterial({color:0x7a0000,transparent:true,opacity:0,depthTest:false,depthWrite:false,fog:false}),redP=new T.Mesh(plane,redM);redP.position.z=-.001;redP.renderOrder=19;veil.add(redP);
const msgC=document.createElement('canvas');msgC.width=1024;msgC.height=160;const msgTx=new T.CanvasTexture(msgC),msgP=new T.Mesh(plane,new T.MeshBasicMaterial({map:msgTx,transparent:true,depthTest:false,depthWrite:false,fog:false}));msgP.scale.set(1.5,.235,1);msgP.position.set(0,.18,-1.7);msgP.renderOrder=21;msgP.visible=false;cam.add(msgP);
function vrSay(t){const g=msgC.getContext('2d');g.clearRect(0,0,1024,160);g.font='bold 62px "Rubik Wet Paint",Impact,sans-serif';g.textAlign='center';g.lineWidth=10;g.strokeStyle='#000';g.fillStyle='#e0221f';g.strokeText(t,512,100,1000);g.fillText(t,512,100,1000);msgTx.needsUpdate=true}
for(const b of document.querySelectorAll('.vrb'))b.onclick=()=>VR.start();
VR.init();gl.setAnimationLoop(frame);
