/* What keeps rounds different: missions, twists, perks, events, emotes, trails, daily goals, badges and a ghost to race. */

/* ---------- Missions ---------- */
const JOBS=[{n:'Fix 4 breakers',one:'breaker',t:5,do:'Restoring power'},{n:'Find 6 name tags',one:'name tag',t:.05,touch:true},{n:'Light 5 candles',one:'candle',t:2.2,loud:true,do:'Lighting'},{n:'Carry 3 fuses to the box',one:'fuse',own:true},{n:'Hold out until the doors open',own:true},{n:'Survive',own:true,noexit:true}];
const HOLD=80;let jobProps=null,fuseBox=null;
function jobSpots(n){const R=rng(mapSeed*3+G.job*77+5),l=[];MAP.forEach((row,r)=>[...row].forEach((k,c)=>{if(k==='.'&&!pipes.some(p=>p.x===c*CELL&&p.z===r*CELL))l.push([c,r,R()])}));const o=[];while(o.length<n&&l.length){l.sort((a,b)=>Math.min(9,...o.map(p=>Math.abs(p[0]-b[0])+Math.abs(p[1]-b[1])))+b[2]*3-Math.min(9,...o.map(p=>Math.abs(p[0]-a[0])+Math.abs(p[1]-a[1])))-a[2]*3);o.push(l.shift())}return o.map(([c,r])=>V(c*CELL,.9,r*CELL))}
function setupJob(){if(jobProps)world.remove(jobProps);jobProps=new T.Group();world.add(jobProps);fuseBox=null;const base=breakers.base||[];breakers.length=0;const j=G.job;
 const prop=(p,make)=>{const g=new T.Group(),b=new Batch();make(b);b.build(g,false);g.position.copy(p);jobProps.add(g);return g};
 if(j===0)breakers.push(...base);
 if(j===1)for(const p of jobSpots(6)){const g=prop(p,b=>b.add(glow('#8fd0ff'),G3.box,0,0,0,.3,.42,.025).add(M.metal,G3.box,0,0,0,.35,.47,.018).add(M.dark,G3.cyl,0,.42,0,.012,.4,.012));breakers.push({p,draw(v){g.visible=v<1;g.rotation.y=clock*1.6;g.position.y=1+Math.sin(clock*2+p.x)*.08}})}
 if(j===2)for(const p of jobSpots(5)){const g=prop(V(p.x,0,p.z),b=>b.add(M.dark,G3.cyl,0,.35,0,.05,.7,.05).add(M.metal,G3.cyl,0,.72,0,.26,.05,.26).add(BONE,G3.cyl,0,.86,0,.075,.26,.075).add(BONE,G3.cyl,.13,.82,.06,.05,.17,.05).add(BONE,G3.cyl,-.12,.8,.08,.045,.13,.045)),f=new T.Mesh(G3.ball,glow('#ffa63a'));g.add(f);breakers.push({p,draw(v){f.visible=v>0;f.position.y=1.06;f.scale.set(.045,.1*Math.max(.3,v)*(1+Math.sin(clock*17+p.x)*.15),.045)}})}
 if(j===3){fuseBox=base[0].p;const m=prop(V(fuseBox.x,2.9,fuseBox.z),b=>b.add(glow('#ffd34a'),FANG,0,0,0,.2,.4,.2,Math.PI));for(const p of jobSpots(3)){const g=prop(p,b=>b.add(M.dark,G3.cyl,0,-.2,0,.12,.07,.12).add(glow('#ffd34a'),G3.cyl,0,0,0,.09,.34,.09).add(M.dark,G3.cyl,0,.2,0,.12,.07,.12));breakers.push({p,draw(v){g.visible=v===0;g.rotation.y=clock;m.position.y=2.9+Math.sin(clock*3)*.12}})}}
 for(const b of base)if(b.g)b.g.visible=j===0||j===3&&b===base[0];G.br=j>=4?[0]:breakers.map(()=>0)}
function jobText(){const J=JOBS[G.job],d=G.br.filter(x=>x>=1).length;if(G.job===5)return G.mod==='hide'?'Stay hidden':'Do not get caught';if(G.job===4)return G.br[0]>=1?'Get to the exit':`Doors open in ${Math.ceil((1-G.br[0])*HOLD)}`;if(d>=G.br.length)return'Get to the exit';if(me.fuse)return'Take the fuse to the box';return J.one[0].toUpperCase()+J.one.slice(1)+`s ${d} of ${G.br.length}`}
/* host side of the missions that are not "stand here and fix it" */
function hostJob(dt){if(G.job===4&&G.br[0]<1&&(!G.free||realIn())){G.br[0]=Math.min(1,G.br[0]+dt/HOLD);if(G.br[0]>=1)toAll({t:'ev',k:'power',by:[],left:0})}
 if(G.job===3){const held=new Set();for(const e of alive('s')){if(e.fuse!=null){if(e.p.distanceTo(fuseBox)<2.6){G.br[e.fuse]=1;e.fuse=null;tell(e,{t:'ev',k:'fuse',v:0});toAll({t:'ev',k:'power',by:[e.id],left:G.br.filter(x=>x<1).length})}else held.add(e.fuse)}else{const i=G.br.findIndex((v,i)=>v===0&&breakers[i].p.distanceTo(e.p)<1.7);if(i>=0){e.fuse=i;G.br[i]=.5;held.add(i);tell(e,{t:'ev',k:'fuse',v:1})}}}G.br.forEach((v,i)=>{if(v===.5&&!held.has(i))G.br[i]=0})}
 for(const e of G.pl.values()){e.vanish=(e.vanish||0)-dt}G.glue=(G.glue||[]).filter(q=>(q.t-=dt)>0);
 // something happens every so often
 if((G.wxW-=dt)<=0){G.wxW=rnd(30,46);const n=Object.keys(EVENTS)[Math.random()*Object.keys(EVENTS).length|0];toAll({t:'ev',k:'wx',n,s:EVENTS[n][1]});if(n==='sleep')for(const m of alive('m')){m.frozen=7;tell(m,{t:'ev',k:'nap'})}if(n==='reveal')for(const m of alive('m'))if(m.bot&&m.ai){m.ai.who=prey().filter(o=>!o.hid)[0]||null;m.ai.seen=7}
  if(n==='drop')for(let i=0;i<3;i++)spawnItem()}}
/* where an AI survivor wants to go; true means stand still and work */
function jobAI(e,a){const J=JOBS[G.job];if(G.mod==='hide'&&lockers.length){const l=lockers[e.id%lockers.length];a.P=V(l.c*CELL,RAD,l.r*CELL);a.goal=[l.c,l.r];if(e.p.distanceTo(l.p)<2){e.p.copy(l.p);e.hid=true;return true}return false}
 if(G.job>=4||G.free&&!realIn()){if(!a.P||e.p.distanceTo(a.P)<2.5){const c=rndCell();a.P=V(c[0]*CELL,RAD,c[1]*CELL)}a.goal=cellOf(a.P);return false}
 if(G.job===3){if(e.fuse!=null){a.P=fuseBox;a.goal=cellOf(fuseBox);return false}if(a.b==null||G.br[a.b]!==0){const u=G.br.map((v,i)=>v===0?i:-1).filter(i=>i>=0);a.b=u.length?u[Math.random()*u.length|0]:null}if(a.b==null){a.P=fuseBox;a.goal=cellOf(fuseBox);return false}}
 else if(a.b==null||G.br[a.b]>=1){const u=G.br.map((_,i)=>i).filter(i=>G.br[i]<1);a.b=u[Math.random()*u.length|0]}
 a.P=breakers[a.b].p;a.goal=cellOf(a.P);if(!J.own&&e.p.distanceTo(a.P)<2.2){e.using=a.b;return!J.touch}return false}

/* ---------- Twists: a new rule for the whole round ---------- */
Object.assign(MODS,{moon:'Low gravity',swarm:'Three monsters',turbo:'Everyone is faster',hide:'Hide and seek',fog:'Thick fog',tag:'Tag rush'});
function pickTwist(m){if(!G.night&&!G.wantYard&&!cfg.simple){const n=newJob(true);return{...m,...n,free:1}}m.job=G.night?0:Math.random()*5|0;if(G.night||G.wantYard)return m;if(cfg.simple){m.job=0;return m}if(Math.random()<.55)m.mod=['moon','swarm','turbo','hide','fog','tag','two','dead'][Math.random()*8|0];if(m.mod==='hide'||m.mod==='tag')m.job=5;return m}
const speedMul=()=>(G.mod==='turbo'?1.2:1)*(G.wx==='gas'?1.22:1),gravOf=e=>GRAV*(G.mod==='moon'?.5:1)*(G.wx==='float'?.42:1)*(e===me&&me.perk==='feather'?.74:1);
const glueMul=e=>e.role==='m'&&(G.glue||[]).some(q=>Math.hypot(q.x-e.p.x,q.z-e.p.z)<1.9)?.38:1;

/* ---------- Events ---------- */
const EVENTS={mist:['Fog is pouring in',12],float:['Gravity lets go',10],gas:['Something in the vents. Move faster',11],reveal:['It can smell all of you',6],sleep:['It stopped to listen. Go now',7],drop:['Supplies fell through the ceiling',2],quake:['The building is moving',5]};
function funTick(dt){if(G.wxT>0&&(G.wxT-=dt)<=0)G.wx='';if(!G.host&&G.glue)G.glue=G.glue.filter(q=>(q.t-=dt)>0);if(G.yard)return;const want=theme.d*(G.mod==='fog'?2.3:1)*(G.wx==='mist'?2.6:1);scene.fog.density+=(want-scene.fog.density)*Math.min(1,dt*1.5);if(G.wx==='quake'&&!VR.on){const k=calm?.006:.03;cam.position.x+=rnd(-k,k);cam.position.y+=rnd(-k,k);if(Math.random()<dt*9)FX.puff(V(eye.x+rnd(-5,5),5.6,eye.z+rnd(-5,5)),3,[.5,.46,.38],.14,.4);if(Math.random()<dt*3)Snd.thud(.25)}
 // glue on the floor, trails behind people
 for(const q of G.glue||[])if(Math.random()<.2)FX.emit(q.x+rnd(-1.3,1.3),.1,q.z+rnd(-1.3,1.3),0,.35,0,{life:.8,size:.16,col:[.45,.85,.25],a:.3});
 if(radarT>0&&(radarT-=dt)<=0)showRadar(false);perkTick(dt)}
function trails(dt){for(const e of G.pl.values()){e.emT=(e.emT||0)-dt;if(!e.tr||e.role==='m'||e.hid||!e.av||e.vanish>0||(e.ts=(e.ts||0)+(e.lt?e.lt.distanceTo(e.rp):0))<.28){(e.lt??=V()).copy(e.rp);continue}e.ts=0;(e.lt??=V()).copy(e.rp);const c=TRAILS[e.tr][2];for(let i=0;i<2;i++)FX.emit(e.rp.x+rnd(-.15,.15)+Math.sin(e.yaw)*.4,e.rp.y-.2+rnd(0,.4),e.rp.z+rnd(-.15,.15)+Math.cos(e.yaw)*.4,0,.15,0,{life:1,size:.09,col:c,a:.55,swirl:.5,drag:1})}}
const TRAILS=[['None',1],['Embers',2,[2.4,.7,.15]],['Frost',4,[.5,1.2,2.2]],['Toxic',6,[.6,2,.3]],['Violet',9,[1.5,.4,2.4]]];

/* ---------- Items ---------- */
Object.assign(ITEM,{d:'DECOY',v:'VANISH',s:'SPRING',g:'GLUE',r:'RADAR',h:'SHIELD'});
const ITEMC={f:'#e8f6ff',a:'#ff5a2a',d:'#ffd34a',v:'#b08cff',s:'#6dff9c',g:'#a4e04a',r:'#5ac8ff',h:'#fff0a0'},ITEMT={f:'Flash bulb. Point it at the monster',a:'Adrenaline. Run',d:'Decoy. It will chase the noise',v:'Vanish for 6 seconds',s:'Spring. Launch yourself up',g:'Glue. Drop it behind you',r:'Radar. Shows what you need',h:'Shield. Blocks one catch'},itemK=k=>k in ITEM?k:'f';
function spawnItem(){const used=[...G.items.values()].map(o=>o.i),f=itemSpots.map((_,i)=>i).filter(i=>!used.includes(i));if(!f.length)return;const id=G.itemId=(G.itemId||0)+1,i=f[Math.random()*f.length|0],k='ffadvsgrh'[Math.random()*9|0];G.items.set(id,{k,i});toAll({t:'ev',k:'item',n:id,w:k,i})}
function useNew(e,k){const p=[e.p.x,e.p.z].map(v=>Math.round(v*10)/10);
 if(k==='d'){for(const m of alive('m'))if(m.bot&&m.ai){m.ai.who=null;m.ai.rush=0;m.ai.goal=cellOf(e.p);m.ai.look=4;m.ai.t=0}toAll({t:'ev',k:'decoy',p})}
 if(k==='v'){e.vanish=6;for(const m of alive('m'))if(m.ai?.who===e)m.ai.who=null;toAll({t:'ev',k:'vanish',id:e.id})}
 if(k==='s'){if(e.bot)e.v.y=11;tell(e,{t:'ev',k:'spring'})}
 if(k==='g'){(G.glue??=[]).push({x:p[0],z:p[1],t:16});toAll({t:'ev',k:'glue',p})}
 if(k==='r')tell(e,{t:'ev',k:'radar'});if(k==='h'){e.shield=true;tell(e,{t:'ev',k:'shield'})}return true}
/* a shield or Second wind turns a catch into a shove */
function saved(v,m){if(!(v.shield||v.perk==='second'&&!v.used))return false;if(v.shield)v.shield=false;else v.used=true;m.frozen=2;if(!m.bot)tell(m,{t:'ev',k:'nap'});const d=v.p.clone().sub(m.p).setY(0).normalize();if(v.bot){v.v.set(d.x*10,6,d.z*10)}toAll({t:'ev',k:'saved',id:v.id,d:[d.x,d.z]});return true}
let radarT=0;const radar=[];function showRadar(on){for(const s of radar)scene.remove(s);radar.length=0;if(!on)return;radarT=10;const add=(p,c)=>{const s=new T.Sprite(new T.SpriteMaterial({map:senseMat.map,color:lin(c),transparent:true,depthTest:false,depthWrite:false,fog:false}));s.scale.set(1.6,1.6,1);s.position.copy(p);s.renderOrder=9;scene.add(s);radar.push(s)};
 G.br.forEach((v,i)=>v<1&&breakers[i]&&add(breakers[i].p,'#5ac8ff'));if(fuseBox)add(fuseBox,'#ffd34a');const [c,r]=cellsOf('E')[0];add(V(c*CELL-1,1.6,r*CELL),'#6dff9c')}

/* ---------- Perks: pick one of three every round ---------- */
const PERKS={dbl:['Double jump','Jump again in the air'],sprint:['Sprinter','Higher top speed'],grip:['Iron grip','Climb twice as long'],long:['Long slide','Slide much further'],feather:['Feather','Fall slowly, jump higher'],hands:['Quick hands','Finish jobs faster'],quiet:['Soft hands','It cannot hear you run'],second:['Second wind','Survive your first catch'],eyes:['Night eyes','See better in the dark'],pack:['Packed bag','Start with an item'],sixth:['Sixth sense','See it through walls up close'],lungs:['Deep breath','Hide twice as long']},
 MPERKS={reach:['Long arms','Catch from further away'],leap:['Coiled','Pounce far more often'],skin:['Thick skin','Flashes barely stop you'],track:['Tracker','Runners glow through walls'],haste:['Hunger','You are faster']};
let perkL=[],perkT=0;
function offerPerks(){me.perk=null;const src=me.role==='m'?MPERKS:PERKS,k=Object.keys(src);perkL=[];while(perkL.length<3)perkL.push(k.splice(Math.random()*k.length|0,1)[0]);perkT=10;const box=$('perks');box.textContent='';perkL.forEach((id,i)=>{const b=document.createElement('button'),t=document.createElement('b');t.textContent=src[id][0];b.append(t,src[id][1]);b.onclick=()=>takePerk(i);box.append(b)});box.hidden=false}
function takePerk(i){const id=perkL[i];if(!id||me.perk)return;me.perk=id;perkT=0;$('perks').hidden=true;me.gripK=id==='grip'?.5:1;Snd.tone('triangle',400,900,.2,.15);say((PERKS[id]||MPERKS[id])[0],1.2);if(G.host)setPerk(mine(),id);else Net.up?.send({t:'perk',v:id})}
function setPerk(e,id){if(!e||e.perk||!(id in(e.role==='m'?MPERKS:PERKS)))return;e.perk=id;if(id==='pack'&&!e.item){e.item='fadvsgrh'[Math.random()*8|0];tell(e,{t:'ev',k:'have',w:e.item})}}
function perkTick(dt){if(perkT>0){if(VR.on)takePerk(0);else if((perkT-=dt)<=0&&!me.perk)takePerk(Math.random()*3|0)}
 for(const e of G.pl.values())if(e.av&&e.id!==G.my&&e.st==='a'){const d=e.rp.distanceTo(me.p);if(me.role==='s'&&me.perk==='sixth'&&e.role==='m')e.av.mark.visible=d<15;if(me.role==='m'&&e.role==='s'&&me.perk==='track'){const v=e.lp2?e.lp2.distanceTo(e.rp)/Math.max(dt,.001):0;(e.lp2??=V()).copy(e.rp);e.fast=(e.fast||0)*.9+v*.1;if(e.fast>5.6&&d<22)e.av.mark.visible=true}if(me.role==='m'&&G.wx==='reveal'&&e.role==='s')e.av.mark.visible=true}}

/* ---------- Emotes ---------- */
const EMOTES=['wave','clap','spin','flop'];
function emote(n){if(!G.on||mine()?.st!=='a'||mine().emT>0)return;if(G.host)toAll({t:'ev',k:'em',id:G.my,n});else Net.up?.send({t:'em',n})}
function emoteHand(e,m,to,r,f,t){const p=e.rp,n=e.em;if(n===0){if(m.s>0)to.copy(p).addScaledVector(r,.55+Math.sin(t*11)*.2).add(V(0,1.25,0));return}if(n===1){to.copy(p).addScaledVector(f,.55).addScaledVector(r,m.s*(.06+Math.abs(Math.sin(t*10))*.28)).add(V(0,.55,0));return}if(n===2){to.copy(p).addScaledVector(r,m.s*1.1).add(V(0,.4,0));return}to.copy(p).addScaledVector(r,m.s*.9).add(V(0,-.42,0))}
function emoteBody(e,root,t){if(e.em===2)root.rotation.y+=t*9;if(e.em===3){root.rotation.x=-1.45;root.position.y-=.28}if(e.em===1)root.position.y+=Math.abs(Math.sin(t*5))*.1}

/* ---------- Daily goals and badges ---------- */
const STATS={Vault:'Vault',Slide:'Slide','Wall run':'Wall run',Swing:'Swing from a bar','Wall kick':'Kick off a wall',job:'Finish a job',out:'Escape',catch:'Catch someone',item:'Use an item',miss:'Dodge a claw',hide:'Hide in a locker',lamp:'Find a lantern',win:'Finish the Yard course'};
const QPOOL=[['Vault',12],['Slide',15],['Wall run',10],['Swing',12],['Wall kick',10],['job',6],['out',2],['item',5],['miss',4],['hide',4],['win',2]];
const BADGES=[['First steps','Vault',1],['Greased','Slide',100],['Sideways','Wall run',50],['Hang time','Swing',75],['Electrician','job',40],['Slippery','miss',25],['Survivor','out',10],['Ghost of the ward','out',50],['Hunter','catch',25],['Nightmare','catch',100],['Claustrophile','hide',30],['Gadgeteer','item',50]];
prog.stats??={};prog.badges??=[];prog.trail??=0;
function quests(){const d=today();if(prog.q?.day!==d){const R=rng(d*31),l=[...QPOOL],o=[];while(o.length<3){const [k,n]=l.splice(R()*l.length|0,1)[0];o.push({k,n,b:prog.stats[k]||0,d:0})}prog.q={day:d,l:o};save()}return prog.q.l}
function stat(k,n=1){if(!(k in STATS))return;prog.stats[k]=(prog.stats[k]||0)+n;for(const q of quests())if(q.k===k&&!q.d&&prog.stats[k]-q.b>=q.n){q.d=1;xp(60,'daily goal done')}BADGES.forEach(([t,s,c],i)=>{if(s===k&&prog.stats[k]>=c&&!prog.badges.includes(i)){prog.badges.push(i);xp(50,'badge: '+t);Snd.power()}});save()}
function goals(){const a=$('qlist'),b=$('blist');a.textContent=b.textContent='';const line=(box,l,r,ok)=>{const p=document.createElement('p'),x=document.createElement('span'),y=document.createElement('span');x.textContent=l;y.textContent=r;if(ok)p.className='ok';p.append(x,y);box.append(p)};for(const q of quests()){const v=Math.min(q.n,(prog.stats[q.k]||0)-q.b);line(a,STATS[q.k],q.d?'Done':v+' of '+q.n,q.d)}BADGES.forEach(([t,s,n],i)=>{const ok=prog.badges.includes(i);line(b,t+': '+STATS[s].toLowerCase(),ok?'Earned':Math.min(n,prog.stats[s]||0)+' of '+n,ok)})}
function trailPick(){const box=$('trails');box.textContent='';TRAILS.forEach(([n,l],i)=>{const b=document.createElement('button');b.textContent=level()>=l?n:n+' (level '+l+')';b.disabled=level()<l;b.setAttribute('aria-pressed',prog.trail===i);b.onclick=()=>{prog.trail=i;save();trailPick()};box.append(b)})}

/* ---------- Race your own best run in the Yard ---------- */
const racer={rec:[],best:store.get('ghost',null),e:null,t:0,
 tick(dt){if(!course.on){if(this.e?.av)showAv(this.e.av,false);this.rec=[];this.t=0;return}if((this.t-=dt)<=0&&this.rec.length<3000){this.t=.1;this.rec.push(...[me.p.x,me.p.y,me.p.z,me.yaw].map(v=>Math.round(v*100)/100))}
  if(!Array.isArray(this.best)||this.best.length<8)return;const i=Math.floor(course.t*10)*4,B=this.best;if(i+7>=B.length){if(this.e?.av)showAv(this.e.av,false);return}const e=this.e??={...body(),rp:V(),yaw:0,pitch:0,av:makeAvatar('s','#c8c6bd',false,0,2)},k=course.t*10%1;e.av.tag.visible=false;e.rp.set(...[0,1,2].map(n=>B[i+n]+(B[i+4+n]-B[i+n])*k));e.yaw=B[i+3];showAv(e.av,e.rp.distanceTo(me.p)>1.3);pose(e,dt,clock,eye)},
 save(){this.best=this.rec;store.set('ghost',this.rec);this.rec=[]},gone(){if(this.e){this.e.av.free();this.e=null}}};

/* ---------- Reactions to everything above, on every device ---------- */
function funEvent(m,who){
 if(m.k==='round'){G.wx='';G.wxT=0;G.glue=[];me.fuse=false;showRadar(false);offerPerks()}
 if(m.k==='end'||m.k==='got'&&m.id===G.my||m.k==='out'&&m.id===G.my){$('perks').hidden=true;perkT=0;showRadar(false)}
 if(m.k==='wx'&&m.n in EVENTS){G.wx=m.n;G.wxT=num(m.s,1,20);say(EVENTS[m.n][0],2.4);if(m.n==='float'){Snd.tone('sine',300,90,1.4,.25)}else if(m.n==='gas')Snd.hiss(900,2.2,.3,1,0,1800);else if(m.n==='quake')Snd.thud(1);else Snd.sting(.25)}
 if(m.k==='nap'){me.frozen=Math.max(me.frozen,2)}
 if(m.k==='fuse'){me.fuse=!!m.v;if(m.v){say('Got a fuse. Take it to the box',1.8);Snd.clank()}}
 if(m.k==='decoy'&&Array.isArray(m.p)){const p=V(num(m.p[0],0,84),1,num(m.p[1],0,84));FX.sparks(p,20,1);for(let i=0;i<7;i++)Snd.at(i*.32,()=>Snd.tone('triangle',1250,1240,.28,.2*Math.max(.1,1-p.distanceTo(me.p)/40)))}
 if(m.k==='vanish'&&who){who.vanish=6;FX.puff(who.rp,16,[.5,.35,.8],.2,.5);Snd.hiss(1600,.6,.2,1,0,300)}
 if(m.k==='spring'){me.v.y=12.8;me.ground=false;me.swing=null;Snd.tone('sine',160,640,.3,.25)}
 if(m.k==='glue'&&Array.isArray(m.p)&&!G.host)(G.glue??=[]).push({x:num(m.p[0],0,84),z:num(m.p[1],0,84),t:16});
 if(m.k==='radar')showRadar(true);if(m.k==='shield')say('Shield up',1.2);
 if(m.k==='saved'&&who){FX.sparks(who.rp,26,1.3);Snd.sting(.4);if(m.id===G.my&&Array.isArray(m.d)){me.v.set(num(m.d[0],-1,1)*11,6,num(m.d[1],-1,1)*11);me.ground=false;white=.5;say('That was close. Run',1.8);rumble(400,.8)}}
 if(m.k==='em'&&who){who.em=num(m.n,0,3)|0;who.emT=2.6}
 if(m.k==='claw'&&me.role==='s'&&m.id!==G.my&&who&&who.rp.distanceTo(me.p)<3.9&&me.hide==null&&!G.yard)setTimeout(()=>{if(G.on&&mine()?.st==='a'&&scare<=0){xp(10,'near miss');stat('miss')}},350);
 if(m.k==='power'&&Array.isArray(m.by)&&m.by.includes(G.my))stat('job');if(m.k==='out'&&m.id===G.my)stat('out');if(m.k==='got'&&m.by===G.my)stat('catch')}
for(const b of document.querySelectorAll('[data-em]'))b.onclick=()=>{$('chatbar').hidden=true;emote(+b.dataset.em)};
