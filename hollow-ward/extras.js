/* Scares, hiding, items, case files, unlocks and the nightly shift. */

/* ---------- Progress, saved on this device ---------- */
const prog=Object.assign({xp:0,files:[],mask:0,streak:0,lastNight:'',escapes:0,catches:0},store.get('prog',{}));
const save=()=>store.set('prog',prog),level=x=>Math.floor(Math.sqrt((x??prog.xp)/60))+1;
let gained=0;
function xp(n,why){const a=level();prog.xp+=n;gained+=n;save();if(why)feed('','+'+n+' '+why);if(level()>a){const m=MASKS.find(m=>m[1]>a&&m[1]<=level());say(m?'New mask: '+m[0]:'Level '+level());Snd.power()}}
const FILES=[
 ['Night porter, week 1','They told me Ward 9 was empty. So who keeps pressing the call button?'],
 ['Intake form','Patient arrived with no name. Asked for one. Took the nurse’s. She does not answer to it any more.'],
 ['Maintenance log','Replaced the bulb outside room 12 again. It is not burning out. Something keeps unscrewing it from the inside.'],
 ['Dr. Halloran, tape 3','It cannot use its legs. We were relieved for about a day. Then we saw what it could do with its arms.'],
 ['Kitchen note','Stop sending two trays to the basement. There is one patient. I do not care what the other one says.'],
 ['Dr. Halloran, tape 7','It learned to knock. It waits until you are alone, then it knocks in the rhythm your mother used.'],
 ['Security report','Camera 4 shows the hallway. Camera 5 shows the same hallway with someone standing in it.'],
 ['Letter, never sent','Dear Sam, I hid in the locker like they said. It walked past me. Then it walked back and stood there for an hour, breathing when I did.'],
 ['Surgery schedule','The Surgeon was not hired. Nobody remembers an interview. The operations have a perfect record of being finished.'],
 ['Electrician’s note','Four breakers, all switched off by hand. You would need to be in four rooms at once. Or have enough arms.'],
 ['Child’s drawing, labelled','“This is my friend. He lives upside down. He says it is my turn to count.”'],
 ['Last page','If you are reading this, you still have your name. Say it out loud before you leave. If something else says it back, run.']];

/* ---------- Which building, which monster ---------- */
const MODS={none:'',dead:'Dying torches',two:'Two monsters',long:'Endless blackouts',fast:'It is faster tonight'};
const today=()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()};
function nightly(day=today()){const R=rng(day*7919);R();return{seed:1+(R()*9e8|0),theme:R()*4|0,kind:R()*3|0,mod:['dead','two','long','fast'][R()*4|0],day}}
function pickMap(){return pickTwist(pickPlace())}
function pickPlace(){if(G.wantYard)return{s:0,th:4,kd:cfg.beast>=0?cfg.beast:0,mod:'none'};if(G.night){const n=nightly(G.night);return{s:n.seed,th:n.theme,kd:n.kind,mod:n.mod}}
 const th=!G.online&&cfg.place>=0?cfg.place:Math.random()*4|0;return{s:th===0&&Math.random()<.4?0:1+(Math.random()*9e8|0),th,kd:!G.online&&cfg.beast>=0?cfg.beast:Math.random()*3|0,mod:'none'}}
function useMap(m){G.kind=num(m.kd,0,2)|0;G.free=!!m.free;buildMap(num(m.s,0,1e9)|0,num(m.th,0,4)|0,G.free);G.mod=m.mod in MODS?m.mod:'none';G.job=num(m.job,0,5)|0;G.map={s:mapSeed,th:mapTheme,kd:G.kind,mod:G.mod,job:G.job,free:G.free?1:0};G.yard=!!theme.out;G.open=false;if(!G.yard)setExit(false);G.items=new Map();clearItems();placeFiles();me.hide=null;if(!G.yard)setupJob()}

/* ---------- Items: a flash that stuns it, and a shot of adrenaline ---------- */
const itemMesh=new Map(),ITEM={f:'FLASH',a:'SHOT'};
function clearItems(){for(const o of itemMesh.values())world.remove(o);itemMesh.clear()}
function showItem(id,k,i){if(itemMesh.has(id)||!itemSpots[i])return;const g=new T.Group(),b=new Batch();
 if(k!=='f'&&k!=='a')b.add(M.dark,G3.cyl,0,-.17,0,.13,.05,.13).add(glow(ITEMC[k]),G3.box,0,.02,0,.17,.26,.17).add(M.metal,G3.cyl,0,.19,0,.05,.08,.05);else if(k==='f')b.add(M.metal,G3.cyl,0,-.12,0,.09,.2,.09).add(glow('#e8f6ff'),G3.ball,0,.1,0,.15,.17,.15);else b.add(M.dark,G3.cyl,0,-.16,0,.07,.08,.07).add(glow('#ff5a2a'),G3.cyl,0,.03,0,.055,.3,.055).add(M.metal,G3.cyl,0,.28,0,.012,.24,.012);
 b.build(g,false);g.position.copy(itemSpots[i]);world.add(g);itemMesh.set(id,g)}
function hostExtra(dt){if(G.phase!=='hunt')return;
 G.itemT=(G.itemT??0)-dt;if(G.itemT<=0){G.itemT=8;if(G.items.size<8)spawnItem()}hostJob(dt);
 for(const e of alive('s'))if(!e.item)for(const [id,o] of G.items)if(itemSpots[o.i].distanceTo(e.p)<1.3){e.item=o.k;G.items.delete(id);toAll({t:'ev',k:'took',n:id});tell(e,{t:'ev',k:'have',w:o.k});break}
 G.darkT-=dt;if(G.darkT<=0){const long=G.mod==='long';G.darkT=long?rnd(18,30):rnd(55,95);toAll({t:'ev',k:'dark',s:long?14:9})}
 // it can hear people running
 for(const e of G.pl.values()){e.lp??=e.p.clone();const v=Math.hypot(e.p.x-e.lp.x,e.p.z-e.lp.z)/dt;e.spd=(e.spd||0)+(Math.min(v,14)-(e.spd||0))*.1;e.lp.copy(e.p)}
 for(const m of alive('m'))if(m.bot&&m.ai&&!m.ai.who){m.ai.ear=(m.ai.ear||0)-dt;if(m.ai.ear<=0){m.ai.ear=1;const l=prey().find(e=>!e.hid&&e.perk!=='quiet'&&!(e.vanish>0)&&e.spd>6.6&&e.p.distanceTo(m.p)<17);if(l){m.ai.goal=cellOf(l.p);m.ai.t=0}}}
 for(const e of alive('s'))if(e.bot&&e.item&&e.ai?.scared>1.2){const m=alive('m').find(m=>m.p.distanceTo(e.p)<4.5);if(m){e.yaw=Math.atan2(e.p.x-m.p.x,e.p.z-m.p.z);useItem(e)}}}
function useItem(e){if(!e.item||e.st!=='a'||e.role!=='s'||G.phase!=='hunt')return;const k=e.item;e.item=null;tell(e,{t:'ev',k:'have',w:''});
 if(k==='a'){if(e.bot&&e.ai)e.ai.scared=4;tell(e,{t:'ev',k:'adr'});return}if(k!=='f'){useNew(e,k);return}
 toAll({t:'ev',k:'flash',id:e.id});const fx=-Math.sin(e.yaw),fz=-Math.cos(e.yaw);for(const m of alive('m')){const dx=m.p.x-e.p.x,dz=m.p.z-e.p.z,d=Math.hypot(dx,dz);if(d<10&&(dx*fx+dz*fz)/(d||1)>.45&&sees(m.p,e.p)){m.frozen=m.perk==='skin'?1.2:3.2;if(m.ai)m.ai.rush=0;tell(m,{t:'ev',k:'stun',s:m.frozen})}}}
function itemPress(){if(G.yard){course.back();return}if(me.item&&mine()?.st==='a'&&me.hide==null){stat('item');if(G.host)useItem(mine());else Net.up?.send({t:'item'})}}

/* ---------- Hiding in lockers ---------- */
function nearLocker(){return me.role==='s'?lockers.findIndex(l=>l.p.distanceTo(me.p)<1.9):-1}
function toggleHide(){if(me.hide!=null){const l=lockers[me.hide];me.p.set(l.c*CELL,RAD,l.r*CELL);me.hide=null;me.hideCd=1.2;Snd.hiss(300,.3,.25,3);return}
 const i=nearLocker();if(i<0||me.hideCd>0||[...G.pl.values()].some(e=>e.id!==G.my&&e.hid&&e.p.distanceTo(lockers[i].p)<.6))return;me.hide=i;me.hideT=G.mod==='hide'?999:me.perk==='lungs'?45:22;stat('hide');me.yaw=lockers[i].yaw+Math.PI-Math.PI;me.yaw=Math.atan2(-(lockers[i].c*CELL-lockers[i].p.x),-(lockers[i].r*CELL-lockers[i].p.z));me.pitch=0;me.v.set(0,0,0);me.slide=0;me.swing=null;Snd.hiss(260,.35,.3,3);Snd.clank()}
function hideTick(dt,use){me.hideCd=(me.hideCd||0)-dt;const press=use&&!me.useWas;me.useWas=use;if(me.role!=='s'||mine()?.st!=='a'){me.hide=null;return false}
 if(press&&me.nb<0){inp.tap=0;const o=lobbyNear();if(o){o.do();return false}toggleHide()}if(me.hide==null)return false;if((me.hideT-=dt)<=0){say('It heard you breathing');toggleHide();return false}
 me.p.copy(lockers[me.hide].p);me.v.set(0,0,0);me.breath=(me.breath||0)-dt;if(me.breath<=0){me.breath=1.7;Snd.hiss(900,.6,.05,1.5,0,500);Snd.hiss(500,.7,.04,1.5,.75,900)}return true}

/* ---------- Case files ---------- */
let fileObjs=[];
function placeFiles(){fileObjs=[];const left=FILES.map((_,i)=>i).filter(i=>!prog.files.includes(i));fileSpots.forEach((p,n)=>{if(left[n]===undefined)return;const g=new T.Group();new Batch().add(std({color:lin('#b98a4a'),emissive:lin('#3a2508')}),G3.box,0,0,0,.42,.03,.56).add(M.sheet,G3.box,.03,.025,.02,.36,.02,.5).build(g,false);g.position.copy(p);world.add(g);fileObjs.push({g,i:left[n]})})}
function openFile(i){$('fileT').textContent=FILES[i][0];$('fileB').textContent=FILES[i][1];$('file').hidden=false;clearTimeout(openFile.t);openFile.t=setTimeout(()=>$('file').hidden=true,9000)}
function listFiles(){$('fcount').textContent=prog.files.length+' of '+FILES.length+' found. They are hidden in the halls.';const l=$('flist');l.textContent='';for(const i of [...prog.files].sort((a,b)=>a-b)){const h=document.createElement('h3'),p=document.createElement('p');h.textContent=FILES[i][0];p.textContent=FILES[i][1];l.append(h,p)}}

/* ---------- Jumpscares. Each one goes silent first, then hits. ---------- */
const heads=[0,1,2].map(k=>{const h=headOf(k);h.visible=false;cam.add(h);return h}),scareLight=new T.PointLight(0xff6a4a,0,5);scareLight.position.set(.5,-.6,.1);cam.add(scareLight);
const claws=[-1,1].map(s=>{const g=new T.Group(),b=new Batch();const m=Sculpt.mesh('clawfalse',HIDE,()=>SHAPES.claw(false));m.rotation.x=Math.PI/2-.25;m.scale.set(-s*1.35,1.35,1.35);g.add(m);b.build(g,false);g.visible=false;cam.add(g);g.s=s;return g});
const LEN=2.4;let scareKind=0,scareHit=false;
function startScare(kind=G.kind||0,type){scare=LEN;scareHit=false;scareKind=type??(VR.on?[0,3][Math.random()*2|0]:Math.random()*4|0);startScare.k=kind;Snd.duck(0,.05);Snd.hush();$('hud').style.opacity=0;rumble(300,.2)}
function endScare(){for(const h of heads)h.visible=false;for(const c of claws)c.visible=false;scareLight.intensity=0;$('hud').style.opacity='';Snd.duck(1,1.5)}
/* 0 it lunges out of the dark  1 it drags you down  2 it is behind you  3 it rises, looks at you, waits */
function drawScare(dt){if(scare<=0)return false;scare-=dt;const t=LEN-scare,h=heads[startScare.k],hit=[.45,.6,1.0,1.25][scareKind],after=t-hit,j=calm?.005:cfg.fear===0?.012:.035;for(const o of heads)o.visible=false;for(const c of claws)c.visible=false;
 let dim=0,red=.55;
 if(after<0){red=.1;scareLight.intensity=0;
  if(scareKind===0)dim=.96;
  if(scareKind===1){const k=clamp(t/.45,0,1);cam.position.y-=.55*k;cam.rotation.z+=.75*k;cam.rotation.x+=.35*k;dim=k*.5;if(t>.3&&t-dt<=.3)Snd.hiss(200,.4,.5,1,0,90)}
  if(scareKind===2){cam.rotation.y+=Math.PI*clamp((t-.35)/.45,0,1);dim=.25}
  if(scareKind===3){const k=clamp(t/.95,0,1);h.visible=true;h.position.set(0,-1.25+k*1.17,-.95);h.rotation.set(.15-k*.1,Math.PI,Math.sin(t*1.2)*.12);if(h.jaw)h.jaw.rotation.x=0;scareLight.intensity=.8*k;dim=.25}}
 else{if(!scareHit){scareHit=true;Snd.scream(cfg.fear===0?.45:1,startScare.k);rumble(1100,1);try{navigator.vibrate?.([120,30,400])}catch{}}
  const k=1-Math.pow(1-clamp(after*7,0,1),3),shake=j*(1+Math.max(0,1-after)),low=scareKind===1;h.visible=true;h.position.set(rnd(-shake,shake),.08+rnd(-shake,shake),-2+k*(1.24+Math.min(.2,after*.13)));h.rotation.set(low?.35:.1,Math.PI,rnd(-j,j)*3+(low?-.6:scareKind===2?.3:0));if(h.jaw)h.jaw.rotation.x=-.15-k*.95-Math.sin(after*42)*.09;
  for(const c of claws){c.visible=true;c.position.set(c.s*(.62-k*.2)+rnd(-j,j)*.5,-.5+k*.2,-.62);c.rotation.set(.3,0,-c.s*(.75-k*.45))}
  if(low){cam.position.y-=.55;cam.rotation.z+=.75}if(scareKind===2)cam.rotation.y+=Math.PI;
  scareLight.intensity=calm?1.7:1.9+Math.sin(after*50)*.5;if(!VR.on)cam.fov+=(58-cam.fov)*.3;if(scare<.35)dim=1-scare/.35}
 $('black').style.opacity=dim;$('red').style.opacity=red;if(scare<=0)endScare();return true}

/* ---------- Things that are not really there ---------- */
const ghost={...body(),rp:V(),yaw:0,pitch:0,av:null,kind:-1};let ghostT=16,ghostMode='',ghostS=0,after=0;
const partsOf=a=>[a.root,...a.arms.flatMap(m=>[m.up,m.fo,m.el,m.hand])],showAv=(a,v)=>{for(const o of partsOf(a))o.visible=v};
function hideGhost(){ghostMode='';if(ghost.av)showAv(ghost.av,false)}
function ahead(min,max){const fx=-Math.sin(me.yaw),fz=-Math.cos(me.yaw);for(let d=max;d>=min;d-=1){const q=V(me.p.x+fx*d,RAD,me.p.z+fz*d),[c,r]=cellOf(q);if(walk(c,r)&&sees(q,me.p))return q.set(c*CELL,RAD,r*CELL)}return null}
function director(dt,near){if(inLobby(me.p)||me.role!=='s'||G.phase!=='hunt'||mine()?.st!=='a'||scare>0){if(ghostMode)hideGhost();return}
 const f=cfg.fear;
 if(!ghostMode){ghostT-=dt;if(ghostT>0||near<15)return;ghostT=[rnd(38,60),rnd(20,40),rnd(11,24)][f];const o=['steps','whisper','knock','bang'];if(f>0)o.push('stand','stand','charge');if(f>1)o.push('charge','flash');const m=o[Math.random()*o.length|0];
  if(m==='steps'){for(let i=0;i<11;i++)Snd.at(i*.14,()=>Snd.step(.06+i*.035,true));return}
  if(m==='whisper'){Snd.whisper();return}if(m==='knock'){for(const t of [0,.35,.5,.85,1.5])Snd.at(t,()=>Snd.thud(.4));return}if(m==='bang'){Snd.thud(1);Snd.clank();return}
  if(m==='flash'){ghostMode='flash';ghostS=.16;Snd.sting(.5);return}
  const q=ahead(m==='charge'?11:9,m==='charge'?20:17);if(!q)return;if(ghost.kind!==G.kind){ghost.av?.free();ghost.av=makeAvatar('m','#b7a896',false,G.kind);ghost.kind=G.kind;ghost.av.tag.visible=false}
  ghost.p.copy(q);ghost.rp.copy(q);ghost.av.last=null;ghost.av.init=false;ghostMode=m;ghostS=m==='stand'?4.5:5;ghost.dim=0;if(m==='charge')Snd.growl(.4);return}
 ghostS-=dt;
 if(ghostMode==='flash'){const h=heads[G.kind];h.visible=ghostS>0;h.position.set(.1,.02,-.95);h.rotation.set(.1,Math.PI,.25);if(h.jaw)h.jaw.rotation.x=-.9;scareLight.intensity=1.2;if(ghostS<=0){h.visible=false;scareLight.intensity=0;ghostMode=''}return}
 const d=ghost.rp.distanceTo(me.p),looking=((ghost.rp.x-me.p.x)*-Math.sin(me.yaw)+(ghost.rp.z-me.p.z)*-Math.cos(me.yaw))/(d||1)>.75;ghost.yaw=Math.atan2(ghost.rp.x-me.p.x,ghost.rp.z-me.p.z);
 if(ghostMode==='charge'){const s=11*dt;ghost.rp.x-=(ghost.rp.x-me.p.x)/d*s;ghost.rp.z-=(ghost.rp.z-me.p.z)/d*s;if(d<2.6||ghostS<=0){hideGhost();dark=Math.max(dark,.7);Snd.sting(.9);rumble(200,.8);return}}
 else{if(looking&&ghostS<4.5-1.1&&!ghost.dim){ghost.dim=.28;Snd.sting(.45)}if(ghost.dim>0&&(ghost.dim-=dt)<=0){hideGhost();return}if(ghostS<=0||d<6){dark=Math.max(dark,.4);hideGhost();return}}
 showAv(ghost.av,true);ghost.av.mark.visible=false;pose(ghost,dt,clock,eye);if(ghost.dim>0)$('black').style.opacity=.8}

/* ---------- Dust in the torch light, screens, case files, items: drawn every frame ---------- */
const dustN=220,dustG=new T.BufferGeometry(),dustP=new Float32Array(dustN*3);for(let i=0;i<dustP.length;i++)dustP[i]=rnd(-6,6);dustG.setAttribute('position',new T.BufferAttribute(dustP,3));
const dust=new T.Points(dustG,new T.PointsMaterial({color:0x9aa38e,size:.03,map:canvasTex(32,32,g=>{const q=g.createRadialGradient(16,16,0,16,16,16);q.addColorStop(0,'#fff');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,32,32)}),transparent:true,opacity:.4,depthWrite:false}));dust.frustumCulled=false;scene.add(dust);
let tvT=0;
function drawExtras(dt,near){const c=eye;for(let i=0;i<dustN;i++)for(let k=0;k<3;k++){const a=i*3+k,o=k?k===1?c.y:c.z:c.x;dustP[a]+=Math.sin(clock*.3+i+k*2)*.0025;let q=dustP[a]-o;if(q>6)dustP[a]-=12;else if(q<-6)dustP[a]+=12;if(Math.abs(dustP[a]-o)>7)dustP[a]=o+rnd(-6,6);if(k===2&&Math.hypot(dustP[a]-c.z,dustP[a-1]-c.y,dustP[a-2]-c.x)<1.3)dustP[a]=c.z+(dustP[a]<c.z?-3:3)}dustG.attributes.position.needsUpdate=true;
 if((tvT-=dt)<=0){tvT=calm?.5:.11;drawTv(clock)}
 for(const o of itemMesh.values()){o.rotation.y=clock*1.5;o.position.y=.55+Math.sin(clock*2+o.position.x)*.08}
 for(let i=fileObjs.length-1;i>=0;i--){const f=fileObjs[i];f.g.rotation.y=clock*.8;f.g.position.y=.6+Math.sin(clock*1.6)*.06;if(me.role==='s'&&mine()?.st==='a'&&f.g.position.distanceTo(me.p)<1.4){world.remove(f.g);fileObjs.splice(i,1);if(!prog.files.includes(f.i)){prog.files.push(f.i);xp(25,'case file');openFile(f.i);Snd.hiss(2400,.25,.2,1)}}}
 dark-=dt;const a=G.phase==='hunt'&&G.br.every(x=>x>=1)&&!inLobby(me.p)?1:0;if(a!==alarm){alarm=a}if(alarm&&(drawExtras.s=(drawExtras.s||0)-dt)<=0){drawExtras.s=1.9;Snd.siren()}
 director(dt,near)}

/* ---------- Results ---------- */
let round0=null;
function results(m){const l=$('rlist');l.textContent='';for(const e of G.pl.values()){const p=document.createElement('p'),a=document.createElement('span'),b=document.createElement('span');a.textContent=e.n+(e.bot?' (AI)':'');b.textContent=e.st==='e'?'Escaped':e.role==='m'?(e.first?'Monster':'Turned'):'Trapped';b.className=e.st==='e'?'ok':'';p.append(a,b);l.append(p)}
 $('rT').textContent=m.why==='out'?'Someone got out':'Nobody got out';$('rxp').textContent='+'+gained+' XP. Level '+level()+(G.night&&prog.lastNight===G.night?'. Streak: '+prog.streak:'');$('rcopy').hidden=!G.night;$('res').hidden=false}
function nightDone(){if(!G.night||prog.lastNight===G.night)return;const d=new Date();d.setDate(d.getDate()-1);const y=d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();prog.streak=prog.lastNight===y?prog.streak+1:1;prog.lastNight=G.night;save()}

/* Runs for every event, on every device, before the normal handling */
function extraEvent(m,who){
 if(m.k==='map')useMap(m);lobbyEvent(m);funEvent(m,who);
 if(m.k==='round'){gained=0;$('res').hidden=true;$('file').hidden=true;me.item=null;ghostT=rnd(12,22);dark=0;me.hide=null;drawExtras.s=0}
 if(m.k==='item')showItem(num(m.n,0,1e6),itemK(m.w),num(m.i,0,30)|0);if(m.k==='took'){const o=itemMesh.get(m.n);if(o){world.remove(o);itemMesh.delete(m.n)}}
 if(m.k==='have'){me.item=m.w in ITEM?m.w:null;if(me.item){say(ITEMT[me.item],1.6);Snd.tone('sine',500,900,.15,.12)}}
 if(m.k==='adr'){me.run=1;me.stam=1;me.flow=Math.max(me.flow,6);me.flowT=6;me.frozen=0;Snd.heart(.5);say('Go go go',1)}
 if(m.k==='flash'&&who){const d=who.rp.distanceTo(me.p);if(d<16){white=Math.max(0,1-d/18)*(calm?.35:.85);Snd.hiss(3000,.3,.35,1,0,900)}}
 if(m.k==='stun'){me.frozen=num(m.s,1,4);white=1.6;say('Blinded',2.5);rumble(400,.6)}
 if(m.k==='dark'){dark=num(m.s,1,20);Snd.down();if(me.role==='s')say('The power is dying',2)}
 if(m.k==='got'){if(m.by===G.my){xp(40,'caught someone');prog.catches++;save()}if(m.id===G.my){me.hide=null;hideGhost()}}
 if(m.k==='power'&&Array.isArray(m.by)){for(const id of m.by){const e=G.pl.get(id),b=e&&breakers.find(b=>b.p.distanceTo(e.rp)<3.5);if(b)FX.sparks(V(b.p.x,1.6,b.p.z),45,1.5)}}
 if(m.k==='got'&&who)FX.puff(who.rp,14,[.5,.08,.06],.2,.5);
 if(m.k==='power'&&Array.isArray(m.by)&&m.by.includes(G.my))xp(30,'breaker');
 if(m.k==='out'&&m.id===G.my){xp(100,'escaped');prog.escapes++;save();nightDone()}
 if(m.k==='end')setTimeout(()=>G.on&&G.phase==='end'&&results(m),1600)}
let white=0;
