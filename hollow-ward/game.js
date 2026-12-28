/* Rules, AI, controls and screens. Whoever hosts (or plays alone) runs the round for everyone. */
const $=id=>document.getElementById(id);
const store={get(k,d){try{return JSON.parse(localStorage.getItem('hollow.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('hollow.'+k,JSON.stringify(v))}catch{}}};
/* ---------- Tuning ---------- */
const WALK=5.3,RUN=8.3,MON_WALK=5.8,MON_RUN=8,AI_WALK=4.9,AI_MON=5.1,AI_CHASE=6.15,JUMP=8.1,HUNT=240,HEAD_START=8,FIX_TIME=5,CLAW_REACH=2.7,FILL_TO=6;
const BOT_NAMES=['Milo','Reese','Quinn','Sasha','Jude','Wren','Ash','Nico','Remy','Blake'];

const cfg={name:store.get('name',''),suit:store.get('suit',0),sens:store.get('sens',6),bright:store.get('bright',5),vol:store.get('vol',7),calm:store.get('calm',matchMedia('(prefers-reduced-motion:reduce)').matches),role:store.get('role','s'),fear:store.get('fear',1),place:store.get('place',-1),beast:store.get('beast',-1),clean:store.get('clean',false),arms:store.get('arms',false),simple:store.get('simple',false),gfx:store.get('gfx',0),uid:store.get('uid',null)};
if(!cfg.uid){cfg.uid=Math.random().toString(36).slice(2,12);store.set('uid',cfg.uid)}if(!cfg.name)cfg.name='Subject'+(10+Math.random()*89|0);
let friends=store.get('friends',{});
const G={on:false,host:false,online:false,code:'',phase:'wait',t:0,br:[0,0,0,0],pl:new Map(),my:0,next:1,snapT:0,why:''};
const body=()=>({p:V(0,RAD,0),v:V(),ground:true,wall:null,stam:1,climb:false,climbing:false,vault:null,slide:0,swing:null,zip:null,zipP:null,wr:1,swcd:0});
const me={...body(),onBounce(){Snd.tone('sine',140,420,.25,.3);FX.puff(this.p,6,[.3,.5,.2],.15,.3);this.trick('Bounce')},role:'s',yaw:0,pitch:0,cd:{claw:0,pounce:0,sense:0},using:-1,frozen:0,senseT:0,run:0,flow:0,flowT:0,trick(n){if(n===this.lastTrick&&this.flowT>3.2)return;this.lastTrick=n;stat(n);this.flow=Math.min(8,this.flow+1);this.flowT=4;const t=$('trick');t.textContent=n+(this.flow>1?'  x'+this.flow:'');t.style.opacity=1;Snd.tone('triangle',200+this.flow*45,260+this.flow*60,.12,.09)}};
const mine=()=>G.pl.get(G.my);
let clock=0,scare=0,sayT=0,spect=0,paused=false;

/* ---------- Players ---------- */
function addPl(o){const e={...body(),st:'a',role:'s',yaw:0,pitch:0,using:-1,rp:V(0,RAD,0),clawT:0,turnT:0,frozen:0,...o};G.pl.set(e.id,e);return e}
function look(e){const own=e.id===G.my,key=e.role+own+(e.role==='m'?G.kind:e.c+'/'+(e.h||0)),color=e.role==='m'?'#b7a896':SUITS[e.c]||SUITS[0];if(!e.av||e.av.key!==key){e.av?.free();e.av=makeAvatar(e.role,color,own,G.kind||0,e.h||0);e.av.key=key;e.tagged=''}
 const fr=!e.bot&&e.u in friends,name=e.n+(e.bot?' (AI)':''),k=name+fr+e.role;if(!own&&e.tagged!==k){e.tagged=k;nameTag(e.av,name,fr,e.role==='m')}}
function rmPl(id){const e=G.pl.get(id);e?.av?.free();G.pl.delete(id)}
const alive=r=>[...G.pl.values()].filter(e=>e.st==='a'&&(!r||e.role===r));

/* ---------- Host: the round ---------- */
const metaOf=e=>({id:e.id,n:e.n,c:e.c,h:e.h||0,tr:e.tr||0,u:e.u,bot:!!e.bot,role:e.role,st:e.st,pid:e.pid||''});
const bits=e=>(e.ground?1:0)|(e.climbing||e.swing?2:0)|(e.slid||e.slide>0?4:0)|(e.hid?8:0);
function sendMeta(){if(!G.host)return;Net.all({t:'meta',l:[...G.pl.values()].map(metaOf),host:G.my});onMeta()}
function onMeta(){for(const e of G.pl.values())look(e);const m=mine();if(m){if(m.role!==me.role){me.role=m.role;me.cd={claw:0,pounce:0,sense:0}}}pads();Net.callAll();if(!$('people').hidden)people()}
function fill(){if(G.yard||G.free)return;const real=[...G.pl.values()].filter(e=>!e.bot).length,bots=[...G.pl.values()].filter(e=>e.bot);let want=Math.max(0,FILL_TO-real);while(bots.length>want)rmPl(bots.pop().id);
 while(bots.length<want){const used=[...G.pl.values()].map(e=>e.n),n=BOT_NAMES.filter(x=>!used.includes(x));bots.push(addPl({id:G.next++,n:n[Math.random()*n.length|0],tr:Math.random()<.4?1+Math.random()*4|0:0,c:Math.random()*SUITS.length|0,h:Math.random()*MASKS.length|0,u:'',bot:true}))}}
function place(e,ch){if(G.free)ch='o';const l=cellsOf(ch),[c,r]=ch==='o'?[TC-2+Math.random()*4|0,27]:l[Math.random()*l.length|0];const p=[c*CELL+rnd(-.8,.8),RAD,r*CELL+rnd(-.8,.8)];e.p.set(...p);e.rp.copy(e.p);e.v.set(0,0,0);e.yaw=G.yard||G.free?0:ch==='M'?.8:Math.PI;return p}
function tell(e,m){if(e.id===G.my)event(m);else if(e.conn?.open)e.conn.send(m)}
function toAll(m){Net.all(m);event(m)}
function round(){fill();if(G.fresh)G.fresh=false;else toAll({t:'ev',k:'map',...pickMap()});G.items=new Map();G.itemT=3;G.darkT=G.mod==='long'?20:rnd(45,80);G.phase='hunt';G.t=G.mod==='tag'?75:G.mod==='hide'?110:HUNT;G.wxW=rnd(22,34);G.glue=[];G.br=G.br.map(()=>0);
 const l=[...G.pl.values()];let mon;if(!G.online&&cfg.role!=='r')mon=cfg.role==='m'?mine():l.find(e=>e.bot);else{const least=Math.min(...l.map(e=>e.was||0)),o=l.filter(e=>(e.was||0)===least);mon=o[Math.random()*o.length|0]}
 mon.was=(mon.was||0)+1;const more=l.filter(e=>e.bot&&e!==mon).slice(0,G.mod==='two'?1:G.mod==='swarm'?2:0);for(const e of l){e.first=e===mon||more.includes(e);e.perk=null;e.used=e.shield=false;e.fuse=null;e.vanish=0;e.item=null;e.hid=false;e.role=e.first?'m':'s';e.st='a';e.turnT=0;e.using=-1;e.frozen=e.first?HEAD_START*(G.mod==='hide'?2.4:1):0;e.ai=null;const p=place(e,e.role==='m'?'M':'S');e.warp=1;tell(e,{t:'ev',k:'spawn',p,yaw:e.yaw,f:e.frozen})}
 sendMeta();toAll({t:'ev',k:'round'})}
function swap(e,r){e.role=r||(e.role==='m'?'s':'m');e.using=-1;sendMeta()}
function finish(why){G.phase='end';G.t=9;toAll({t:'ev',k:'end',why,l:[...G.pl.values()].filter(e=>e.st==='e').map(e=>e.n)})}
function claw(m){if(G.phase==='play'){ // in the Yard, catching someone just makes them the chaser
  if(m.role!=='m'||m.frozen>0||m.clawT>0)return;m.clawT=.9;toAll({t:'ev',k:'claw',id:m.id});const v=alive('s').find(e=>e.p.distanceTo(m.p)<CLAW_REACH);if(v){swap(v,'m');v.frozen=2;tell(v,{t:'ev',k:'turn'});swap(m,'s');sys(m.n+' tagged '+v.n)}return}
 if(G.phase!=='hunt'||m.role!=='m'||m.st!=='a'||m.frozen>0||m.clawT>0)return;m.clawT=.9;toAll({t:'ev',k:'claw',id:m.id});
 const v=prey().filter(e=>e.p.distanceTo(m.p)<(e.slid?1.75:CLAW_REACH+KINDS[G.kind].reach+(m.perk==='reach'?.7:0))&&sees(e.p,m.p)).sort((a,b)=>a.p.distanceTo(m.p)-b.p.distanceTo(m.p))[0];
 if(v&&saved(v,m))return;
 if(v){v.fuse=null;v.st='c';v.turnT=2.6;v.hid=false;v.item=null;if(m.bot){m.frozen=3.5;if(m.ai){m.ai.who=null;m.ai.rush=0}}v.using=-1;v.v.set(0,0,0);toAll({t:'ev',k:'got',id:v.id,by:m.id});sendMeta()}}
function hostTick(dt){
 if(G.phase!=='play'&&!G.free)G.t-=dt;if(G.free)freeTick(dt);if(G.phase==='wait'){if(G.t<=0)round()}else if(G.phase==='end'){if(G.t<=0)round()}
 for(const e of G.pl.values()){e.clawT-=dt;e.frozen-=dt;if(e.st==='c'&&(e.turnT-=dt)<=0){if(G.free){goHome(e);sendMeta();continue}e.st='a';e.role='m';e.frozen=2;e.ai=null;tell(e,{t:'ev',k:'turn'});sendMeta()}if(e.bot&&e.st==='a'&&G.phase!=='end')think(e,dt)}
 if(G.phase==='hunt'){hostExtra(dt);
  G.br.forEach((v,i)=>{if(v>=1||JOBS[G.job].own)return;let rate=0;const by=[];for(const e of alive('s'))if(e.using===i&&e.p.distanceTo(breakers[i].p)<3){rate+=e.bot?.45:e.perk==='hands'?1.8:1;by.push(e.id)}if(rate){G.br[i]=Math.min(1,v+rate*dt/JOBS[G.job].t);if(G.br[i]>=1&&JOBS[G.job].loud)for(const m of alive('m'))if(m.bot&&m.ai&&!m.ai.who){m.ai.goal=cellOf(breakers[i].p);m.ai.t=0}if(G.br[i]>=1)toAll({t:'ev',k:'power',by,left:G.br.filter(x=>x<1).length})}});
  if(G.br.every(x=>x>=1)){const [c,r]=cellsOf('E')[0];for(const e of alive('s'))if(e.p.x>c*CELL-.9&&Math.abs(e.p.z-r*CELL)<2.4){if(G.free){toAll({t:'ev',k:'out',id:e.id});goHome(e);continue}e.st='e';toAll({t:'ev',k:'out',id:e.id});sendMeta()}}
  const left=[...G.pl.values()].some(e=>e.role==='s'&&e.st!=='e');
  if(G.free);else if(!alive('m').length&&![...G.pl.values()].some(e=>e.st==='c'))round();
  else if(!left)finish([...G.pl.values()].some(e=>e.st==='e')?'out':'dead');else if(G.t<=0){if(JOBS[G.job].noexit){for(const e of alive('s')){e.st='e';toAll({t:'ev',k:'out',id:e.id})}sendMeta();finish('out')}else finish('time')}}
 if(G.online&&(G.snapT-=dt)<=0){G.snapT=.075;const r=x=>Math.round(x*100)/100;Net.all({t:'snap',ph:G.phase,tm:r(G.t),br:G.br.map(r),l:[...G.pl.values()].map(e=>[e.id,r(e.p.x),r(e.p.y),r(e.p.z),r(e.yaw),r(e.pitch),bits(e)])})
  for(const [c,s] of Net.conns)if(performance.now()-s.seen>14000){c.close();dropClient(c)}}}

/* ---------- AI ---------- */
function think(e,dt){const a=e.ai??={t:0,seen:0,goal:null,last:e.p.clone(),st:0,side:0};let sp=e.role==='m'?AI_MON*KINDS[G.kind].sp*(G.mod==='fast'?1.1:1)*(G.br.every(x=>x>=1)?1.06:1):AI_WALK*(e.fuse!=null?.88:1),wx=0,wz=0;sp*=speedMul()*glueMul(e);e.using=-1;e.climb=false;if(e.role==='s')e.hid=false;
 if(e.role==='m'&&e.frozen>0){move(e,0,0,dt);return}
 let danger=null;
 if(e.role==='m'){a.look=(a.look||0)-dt;if(a.look<=0){a.look=.25;const s=prey().filter(o=>(!o.hid||G.mod==='hide'&&o.p.distanceTo(e.p)<2.3)&&!(o.vanish>0)).map(o=>[o,o.p.distanceTo(e.p)]).filter(([o,d])=>d<7||d<24&&sees(o.p,e.p)).sort((x,y)=>x[1]-y[1])[0];if(s){a.who=s[0];a.seen=4}}a.seen-=.0001+dt;
  if(a.who&&(a.who.st!=='a'||a.who.role!=='s'||inLobby(a.who.p)||a.seen<=0))a.who=null;
  a.rush=clamp((a.rush||0)+(a.who?dt*.35:-dt),0,1);sp+=(AI_CHASE-AI_MON)*a.rush;
  if(a.who){a.goal=cellOf(a.who.p);const d=a.who.p.distanceTo(e.p);if(d<2.3&&e.clawT<=0)claw(e);if(d<7&&d>3.5&&e.ground&&Math.random()<dt*.35){e.v.y=5;const f=a.who.p.clone().sub(e.p).setY(0).normalize();e.v.x=f.x*9;e.v.z=f.z*9}}
  else{sp*=.72;if(!a.goal||String(cellOf(e.p))===String(a.goal)){const u=breakers.filter((_,i)=>G.br[i]<1),near=Math.random()<.45&&u.length;a.goal=G.mod==='hide'&&Math.random()<.6?(l=>[l.c,l.r])(lockers[Math.random()*lockers.length|0]):near?cellOf(u[Math.random()*u.length|0].p):rndCell()}}
 }else{
  danger=alive('m').filter(m=>m.frozen<=0).map(m=>[m,m.p.distanceTo(e.p)]).filter(([m,d])=>d<5||d<13&&sees(m.p,e.p)).sort((x,y)=>x[1]-y[1])[0]?.[0];
  if(danger)a.scared=1.8;a.scared=(a.scared||0)-dt;if(danger)a.from=cellOf(danger.p);
  if(a.scared<=0||!a.from){const open=G.br.every(x=>x>=1);if(open)a.goal=cellsOf('E')[0];else if(jobAI(e,a)){if(!e.hid)move(e,0,0,dt);return}}}
 // choose the next cell to step into
 a.t-=dt;const [c,r]=cellOf(e.p);
 if(a.t<=0||!a.step||c===a.step[0]&&r===a.step[1]){a.t=.45;const flee=e.role==='s'&&a.scared>0&&a.from,f=field(...(flee?a.from:a.goal)),ns=[[c+1,r],[c-1,r],[c,r+1],[c,r-1]].filter(([x,y])=>walk(x,y)&&f[y*COLS+x]>=0).map(n=>[n,f[n[1]*COLS+n[0]]]);
  if(ns.length){ns.sort((x,y)=>flee?y[1]-x[1]:x[1]-y[1]);const ties=ns.filter(n=>n[1]===ns[0][1]);a.step=ties[Math.random()*ties.length|0][0]}else a.step=[c,r]}
 let tx=a.step[0]*CELL,tz=a.step[1]*CELL;
 if(a.who&&(a.who.p.distanceTo(e.p)<6&&sees(a.who.p,e.p))){tx=a.who.p.x;tz=a.who.p.z}else if(e.role==='s'&&a.goal&&c===a.goal[0]&&r===a.goal[1]&&a.scared<=0){const b=G.br.every(x=>x>=1)?{x:c*CELL+1,z:r*CELL}:a.P||e.p;tx=b.x;tz=b.z}
 a.st+=dt;if(a.st>1.3){if(a.last.distanceTo(e.p)<.6)a.jig=.7;a.last.copy(e.p);a.st=0}
 if(e.role==='s'&&(e.wall?.bar||inPipe(e.p)))e.slide=.35;e.slid=e.slide>0;if(e.role==='s'&&a.scared>0)sp+=1.1;
 let ang=Math.atan2(tx-e.p.x,tz-e.p.z);if((a.jig=(a.jig||0)-dt)>0){ang+=a.jig>.35?2:-2;if(e.ground&&Math.random()<.1)e.v.y=e.role==='m'?6:JUMP}
 wx=Math.sin(ang)*sp;wz=Math.cos(ang)*sp;move(e,wx,wz,dt);const want=Math.atan2(-wx,-wz);e.yaw+=Math.atan2(Math.sin(want-e.yaw),Math.cos(want-e.yaw))*Math.min(1,8*dt)}
function rndCell(){for(;;){const c=Math.random()*COLS|0,r=Math.random()*ROWS|0;if(walk(c,r)&&at(c,r)!=='E')return[c,r]}}

/* ---------- Things that happen, on every device ---------- */
function say(t,s=2.4){if(VR.on)vrSay(t);$('say').textContent=t;$('say').style.opacity=1;sayT=s}
function event(m){const who=G.pl.get(m.id);extraEvent(m,who);
 if(m.k==='spawn'){me.p.set(...m.p);me.v.set(0,0,0);me.yaw=m.yaw;me.pitch=0;me.frozen=m.f;me.stam=1;me.run=me.flow=0;me.slide=0;me.swing=me.zip=me.zipP=null;me.senseT=0;me.using=-1;mine()?.rp.copy(me.p);if(mine()?.av)mine().av.last=null}
 if(m.k==='round')say(mine()?.role==='m'?'You are the '+KINDS[G.kind].n:theme.name+'. '+JOBS[G.job].n+(G.mod!=='none'?'. '+MODS[G.mod]:''),4.2);
 if(m.k==='claw'&&who?.av){who.av.swipe=1;Snd.swipe(who.id===G.my?.3:.35*Math.max(0,1-who.rp.distanceTo(me.p)/16))}
 if(m.k==='got'){if(m.id===G.my){startScare();setTimeout(()=>G.on&&say(G.free?'You wake up back in the lobby':'You are one of them now'),2500)}else{if(m.by===G.my)say('Caught '+who?.n);feed('',(who?.n||'Someone')+' was caught');Snd.growl(.35)}}
 if(m.k==='turn'){me.frozen=1;me.v.set(0,0,0)}
 if(m.k==='power'&&!inLobby(me.p)){Snd.power();if(m.left)say(m.left+' '+JOBS[G.job].one+(m.left>1?'s left':' left'));else{say('The exit is open. Run');Snd.exit()}}
 if(m.k==='out'){if(m.id===G.my)say('You got out');feed('',(who?.n||'Someone')+' escaped')}
 if(m.k==='end'){const l=(m.l||[]).map(String);say(m.why==='dead'?'Nobody got out':m.why==='time'?'Time is up. You all stay here':'Escaped: '+l.join(', ').slice(0,90),6);Snd.growl(.5)}}
function feed(n,t){const p=document.createElement('p');if(n){const b=document.createElement('b');b.textContent=n+': ';p.append(b)}p.append(t);$('feed').append(p);while($('feed').children.length>6)$('feed').firstChild.remove();setTimeout(()=>p.remove(),14000)}

/* ---------- Messages between devices. Everything received is checked first. ---------- */
const num=(x,a,b)=>Number.isFinite(x)?clamp(x,a,b):0,str=(x,n)=>String(x??'').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g,'').slice(0,n);
const BAD=/f+u+c+k|sh[i1]t|b[i1]tch|n[i1]gg|f[a4]gg?|c[u]nt|r[e3]tard|p[o0]rn|wh[o0]re|sl[u]t|\br[a4]pe|\bkys\b|kill yourself/gi;
const clean=t=>{t=t.replace(BAD,m=>'*'.repeat(m.length));if(!Net.priv)t=t.replace(/(https?:\/\/|www\.)\S+|\S+\.(com|gg|net|io|me|org)\S*|\S+@\S+/gi,'[link]').replace(/(\d[\s().-]*){7,}/g,'[number]');return t};
const helloMsg=()=>({t:'hi',tr:prog.trail,h:prog.mask,n:cfg.name,c:cfg.suit,u:cfg.uid});
function fromClient(c,m){if(!G.host||!m||typeof m!=='object')return;const s=Net.conns.get(c);
 if(!s){if(m.t!=='hi')return;if([...G.pl.values()].filter(e=>!e.bot).length>=MAX_PLAYERS){c.send({t:'full'});setTimeout(()=>c.close(),400);return}
  const e=addPl({id:G.next++,n:clean(str(m.n,14).trim())||'Subject',c:num(m.c,0,SUITS.length-1)|0,h:num(m.h,0,MASKS.length-1)|0,tr:num(m.tr,0,4)|0,u:str(m.u,12),pid:c.peer,conn:c});Net.conns.set(c,{id:e.id,seen:performance.now(),chat:0});
  if(G.phase==='hunt'){const b=[...G.pl.values()].find(x=>x.bot&&x.role==='s');if(b)rmPl(b.id)}
  const p=place(e,'S');c.send({t:'wel',map:G.map,items:[...G.items].map(([n,o])=>[n,o.k,o.i]),id:e.id,priv:Net.priv,ph:G.phase,tm:G.t,br:G.br});sendMeta();c.send({t:'ev',k:'spawn',p,yaw:e.yaw,f:0});sys(e.n+' joined');return}
 s.seen=performance.now();const e=G.pl.get(s.id);if(!e)return;
 if(m.t==='s'&&Array.isArray(m.d)&&e.st==='a'){const d=m.d,q=V(num(d[0],0,84),num(d[1],0,40),num(d[2],0,118));
  if(e.warp&&q.distanceTo(e.p)>4)return;e.warp=0; // ignores old positions sent before a new round
  if(!G.yard&&q.distanceTo(e.p)>=6){if((e.far=(e.far||0)+1)>8){e.far=0;e.warp=1;tell(e,{t:'ev',k:'spawn',p:e.p.toArray(),yaw:e.yaw,f:0})}}else e.far=0;
  if((G.yard||q.distanceTo(e.p)<6)&&at(...cellOf(q))!=='#'){e.p.copy(q);e.ground=!!(d[5]&1);e.climbing=!!(d[5]&2);e.slid=!!(d[5]&4);e.hid=!!(d[5]&8)&&e.role==='s'}e.yaw=num(d[3],-1e4,1e4);e.pitch=num(d[4],-2,2);e.using=e.role==='s'?num(d[6],-1,7)|0:-1}
 if(m.t==='claw')claw(e);if(m.t==='item')useItem(e);if(m.t==='perk')setPerk(e,str(m.v,8));if(m.t==='em'&&!(performance.now()-s.em<2000)){s.em=performance.now();toAll({t:'ev',k:'em',id:e.id,n:num(m.n,0,3)|0})}if(m.t==='swap'&&G.yard&&e.st==='a')swap(e);if((m.t==='swap'||m.t==='place')&&G.free&&!(performance.now()-s.lb<1500)){s.lb=performance.now();lobbyAsk(e,m)}if(m.t==='time'&&G.yard&&!(performance.now()-s.tt<20000)){s.tt=performance.now();sys(e.n+' finished in '+fmt(num(m.v,1,9999)))}if(m.t==='fa')friendMsg(e,{t:'fa',to:m.to});if(m.t==='fr'&&!(performance.now()-s.fr<1500)){s.fr=performance.now();friendMsg(e,{t:'fr',to:m.to})}
 if(m.t==='chat'){const n=performance.now();if(n-s.chat<700)return;s.chat=n;const t=clean(str(m.m,120)).trim();if(t)shout(e,t)}}
function shout(e,t){Net.all({t:'chat',id:e.id,m:t});gotChat(e.id,t)}
function sys(t){Net.all({t:'sys',m:t});feed('',t)}
function gotChat(id,t){const e=G.pl.get(id);if(!e||Net.muted.has(e.pid||'x'))return;feed(e.n,t)}
function dropClient(c){const s=Net.conns.get(c);if(!s)return;Net.conns.delete(c);const e=G.pl.get(s.id);rmPl(s.id);if(e)sys(e.n+' left');if(G.phase!=='hunt')fill();sendMeta()}
function fromHost(m){if(!m||typeof m!=='object')return;
 if(m.t==='wel'){begin({host:false,online:true});useMap(m.map&&typeof m.map==='object'?m.map:{});if(Array.isArray(m.items))for(const o of m.items.slice(0,8))if(Array.isArray(o))showItem(num(o[0],0,1e6),itemK(o[1]),num(o[2],0,30)|0);G.my=num(m.id,0,1e9);Net.priv=!!m.priv;G.phase=str(m.ph,5);G.t=num(m.tm,0,999)}
 if(!G.on)return;
 if(m.t==='meta'&&Array.isArray(m.l)){const ids=new Set();for(const o of m.l.slice(0,16)){const id=num(o.id,0,1e9);ids.add(id);const e=G.pl.get(id)||addPl({id});const was=e.st;Object.assign(e,{n:str(o.n,14),c:num(o.c,0,7)|0,h:num(o.h,0,MASKS.length-1)|0,tr:num(o.tr,0,4)|0,u:str(o.u,12),bot:!!o.bot,role:o.role==='m'?'m':'s',st:'ace'.includes(o.st)?o.st:'a',pid:str(o.pid,60)})}for(const id of [...G.pl.keys()])if(!ids.has(id))rmPl(id);onMeta()}
 if(m.t==='snap'&&Array.isArray(m.l)){G.phase=str(m.ph,5);G.t=num(m.tm,0,999);if(Array.isArray(m.br))G.br=m.br.slice(0,8).map(x=>num(x,0,1));for(const d of m.l.slice(0,16)){const e=G.pl.get(d[0]);if(!e||e.id===G.my)continue;e.p.set(num(d[1],0,84),num(d[2],0,40),num(d[3],0,118));e.yaw=num(d[4],-1e4,1e4);e.pitch=num(d[5],-2,2);e.ground=!!(d[6]&1);e.climbing=!!(d[6]&2);e.slid=!!(d[6]&4);e.hid=!!(d[6]&8)}}
 if(m.t==='ev'&&(m.k!=='spawn'||Array.isArray(m.p)&&m.p.every(Number.isFinite)))event(m);
 if(m.t==='fr'||m.t==='fa')gotFriend(m);if(m.t==='chat')gotChat(m.id,clean(str(m.m,120)));if(m.t==='sys')feed('',str(m.m,60))}
function hostGone(){if(!G.on)return;leave();show('wait');$('waitT').textContent='Disconnected';$('err').textContent='The host left, so this ward closed.'}
const voicePeers=()=>[...G.pl.values()].filter(e=>!e.bot&&e.id!==G.my).map(e=>e.id===hostId()?hostPid():e.pid).filter(Boolean);
const hostId=()=>G.host?G.my:[...G.pl.values()].find(e=>!e.bot&&!e.pid)?.id,hostPid=()=>Net.up?.peer||'';
const onVoiceCall=pid=>voicePeers().includes(pid);

/* ---------- Starting and leaving ---------- */
function begin(o){for(const id of [...G.pl.keys()])rmPl(id);endScare();hideGhost();$('res').hidden=$('file').hidden=$('perks').hidden=true;perkT=0;me.perk=null;me.fuse=false;me.gripK=1;G.wx='';G.glue=[];G.job=0;showRadar(false);me.item=null;me.hide=null;alarm=dark=white=0;wasLobby=true;Object.assign(G,{on:true,free:false,night:0,items:new Map(),code:'',phase:'wait',t:o.online?12:3,br:[0,0,0,0],...o});paused=false;scare=0;$('feed').textContent='';me.senseT=0;me.role='s';me.frozen=0;setExit(false);show('');$('hud').hidden=false;$('mic').hidden=true;pads()}
function hostGame(online,code='',night=0,yard=false){begin({host:true,online,code});G.night=night;G.wantYard=yard;useMap(pickMap());G.fresh=true;G.next=1;const e=addPl({tr:prog.trail,h:prog.mask,id:G.next++,n:cfg.name,c:cfg.suit,u:cfg.uid});G.my=e.id;const p=place(e,'S');event({k:'spawn',p,yaw:e.yaw,f:0});fill();for(const b of G.pl.values())if(b.bot)place(b,'S');sendMeta();if(yard){G.phase='play';G.t=0;say('The Yard. Nothing can hurt you here',3)}else if(G.free){startFree();say('Go down the tunnel when you are ready',3.4)}else say(online?'Waiting for others':'Wake up')}
function leave(){G.on=false;Net.stop();asked.clear();askQ=[];askFrom=null;$('ask').hidden=true;for(const id of [...G.pl.keys()])rmPl(id);G.host=G.online=false;scare=0;endScare();hideGhost();alarm=dark=white=0;me.hide=null;$('res').hidden=$('file').hidden=true;gl.xr.getSession?.()?.end?.();letGo();document.exitPointerLock?.();$('hud').hidden=$('chatbar').hidden=true;$('mic').className='';$('mic').textContent='Mic off';show('menu')}
const WHY={offline:'Could not reach the online service. Check your connection. Online play also does not work inside the Claude preview, only on the game’s own site.',none:'No server has that code. Check it and try again.',full:'That server is full.',lost:'Could not connect to that server. Try again, or switch between Wi-Fi and mobile data.',taken:'Try again.'};
async function go(kind,code,yard){Snd.wake();const job=++Net.job;show('wait');$('waitT').textContent='Connecting';$('err').textContent=kind==='pub'?'Looking for an open ward':'';
 let r;try{if(kind==='pub'){Net.priv=false;r=await Net.joinPublic(helloMsg(),job)}else if(kind==='make'){Net.priv=true;const A='ABCDEFGHJKMNPQRSTUVWXYZ23456789';code=Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>A[x%A.length]).join('');await Net.host('p-'+code);r='host'}else{Net.priv=true;r=await Net.joinCode(code,helloMsg())}}catch(e){r=typeof e==='string'?e:'offline'}
 if(job!==Net.job){if(!G.on)Net.peer?.destroy();return}
 if(r==='host'){hostGame(true,code||'',0,kind==='make'&&!!yard);if(code)feed('','Server code: '+code)}else if(r==='ok'||r==='joined'){G.code=code||''}
 else{Net.peer?.destroy();Net.peer=null;$('waitT').textContent='No way in';$('err').textContent=WHY[r]||WHY.offline;return}
 $('mic').hidden=!Net.voiceOk()}

/* ---------- Controls ---------- */
const inp={x:0,y:0,gx:0,gy:0,slide:0,gclimb:false,guse:false,jump:0,climb:false,use:false},keys={};let stickId=null,lookId=null,sx=0,sy=0,lx=0,ly=0;
function stickHome(){const p=innerHeight>innerWidth;sx=96;sy=innerHeight-(p?130:104);drawStick()}
function drawStick(){const s=$('stick');s.style.left=sx+'px';s.style.top=sy+'px';s.firstChild.style.transform=`translate(${inp.x*44}px,${inp.y*44}px)`}
function setStick(x,y){let dx=(x-sx)/52,dy=(y-sy)/52;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}if(l<.14)dx=dy=0;inp.x=dx;inp.y=dy;drawStick()}
function turn(dx,dy){if(scare>0||VR.on)return;me.yaw-=dx*cfg.sens*.0011;me.pitch=clamp(me.pitch-dy*cfg.sens*.0009,-1.35,1.35)}
function letGo(){stickId=lookId=null;inp.x=inp.y=0;inp.climb=inp.use=false;if(typeof armUI!=='undefined')armReset();for(const k in keys)keys[k]=0;stickHome();document.querySelectorAll('.pad .down').forEach(b=>b.classList.remove('down'))}
const pad=$('touch');let touched=0;
pad.addEventListener('touchstart',e=>{e.preventDefault();touched=1;document.body.classList.remove('gp');gpOn=false;Snd.wake();if(document.activeElement!==document.body)document.activeElement.blur();for(const t of e.changedTouches){if(cfg.arms){armStart(t);continue}if(t.clientX<innerWidth*.45&&stickId===null){stickId=t.identifier;sx=clamp(t.clientX,70,innerWidth);sy=clamp(t.clientY,70,innerHeight-70);setStick(t.clientX,t.clientY)}else if(lookId===null){lookId=t.identifier;lx=t.clientX;ly=t.clientY}}},{passive:false});
pad.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches){if(cfg.arms){armDrag(t);continue}if(t.identifier===stickId)setStick(t.clientX,t.clientY);if(t.identifier===lookId){turn((t.clientX-lx)*2.4,(t.clientY-ly)*2.4);lx=t.clientX;ly=t.clientY}}},{passive:false});
const up=e=>{for(const t of e.changedTouches){if(cfg.arms){armEnd(t);continue}if(t.identifier===stickId){stickId=null;inp.x=inp.y=0;stickHome()}if(t.identifier===lookId)lookId=null}};
pad.addEventListener('touchend',up);pad.addEventListener('touchcancel',up);
let drag=false;pad.addEventListener('mousedown',e=>{if(touched||!G.on)return;Snd.wake();if(me.role==='m'&&(document.pointerLockElement||drag))doClaw();drag=true;try{pad.requestPointerLock?.()?.catch?.(()=>{})}catch{}});
addEventListener('mousemove',e=>{if(!touched&&G.on&&!paused&&(document.pointerLockElement===pad||drag&&e.buttons))turn(e.movementX,e.movementY)});addEventListener('mouseup',()=>drag=false);
function hold(id,down,upf){const b=$(id),d=e=>{e.preventDefault();e.stopPropagation();Snd.wake();b.classList.add('down');down()},u=e=>{e.preventDefault();b.classList.remove('down');upf?.()};
 b.addEventListener('touchstart',e=>{touched=1;d(e)},{passive:false});b.addEventListener('touchend',u);b.addEventListener('touchcancel',u);b.addEventListener('mousedown',d);b.addEventListener('mouseup',u);b.addEventListener('mouseleave',u)}
hold('jump',()=>inp.jump=.15);hold('climb',()=>inp.climb=true,()=>inp.climb=false);hold('slideB',()=>inp.slide=.18);hold('use',()=>{inp.use=true;inp.tap=.3},()=>inp.use=false);
hold('itemB',()=>itemPress());hold('claw',doClaw);hold('pounce',doPounce);hold('sense',doSense);
function free(){return G.on&&mine()?.st==='a'&&me.role==='m'&&me.frozen<=0}
function doClaw(){if(!free()||me.cd.claw>0)return;me.cd.claw=1;if(G.host)claw(mine());else Net.up?.send({t:'claw'})}
function doPounce(){if(!free()||me.cd.pounce>0||!me.ground)return;me.cd.pounce=KINDS[G.kind].pounce*(me.perk==='leap'?.5:1);me.v.set(-Math.sin(me.yaw)*13,clamp(5.4+me.pitch*3,4.5,8),-Math.cos(me.yaw)*13);me.air=.55;Snd.growl(.25)}
function doSense(){if(!free()||me.cd.sense>0)return;me.cd.sense=KINDS[G.kind].sense;me.senseT=4;Snd.growl(.3)}
addEventListener('keydown',e=>{if(/INPUT/.test(e.target.tagName)||!G.on)return;const k=e.code;if(k==='Escape'){pause(!paused);return}if(paused||e.repeat)return;if(k==='Enter'||k==='KeyT'){e.preventDefault();openChat();return}
 if(k==='Space'||k.startsWith('Arrow'))e.preventDefault();keys[k]=1;if(k==='Space')me.role==='m'?doPounce():inp.jump=.15;if(k==='KeyC')inp.slide=.18;if(k==='KeyR')itemPress();if(/^Digit[123]$/.test(k)&&perkT>0)takePerk(+k[5]-1);else if(k==='KeyG')emote(Math.random()*4|0);if(k==='KeyF')doClaw();if(k==='KeyQ')doSense()});
addEventListener('keyup',e=>keys[e.code]=0);
for(const n of ['gesturestart','contextmenu','dblclick'])document.addEventListener(n,e=>e.preventDefault());
function pads(){$('padS').hidden=me.role==='m';$('padM').hidden=me.role!=='m';$('bar').hidden=me.role==='m'}

/* ---------- Screens ---------- */
const PAGES=['goals','load','warn','files','menu','solo','priv','you','how','set','pause','people','wait'];let backTo='menu';
function show(id){if(id==='set')backTo=G.on?'pause':'menu';if(id==='back')id=backTo;for(const p of PAGES)$(p).hidden=p!==id;if(id==='files')listFiles();if(id==='you'){masks();trailPick()}if(id==='goals')goals();if(id==='menu')menuInfo()}
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{Snd.wake();show(b.dataset.go)}));
function pause(p){paused=p;letGo();if(p)document.exitPointerLock?.();show(p?'pause':'');$('codeline').textContent=G.code?'Server code: '+G.code:G.online?'You are online. The ward does not stop.':'';$('copy').hidden=!G.code;$('swapB').hidden=!G.yard&&!(G.free&&me.role==='m');$('swapB').textContent=me.role==='m'?'Be a survivor':'Be the monster';$('copy').textContent='Copy invite'}
$('menuB').onclick=()=>pause(true);$('resume').onclick=()=>pause(false);$('leave').onclick=leave;$('cancel').onclick=()=>{Net.job++;if(!G.on)Net.peer?.destroy();show('menu')};
$('goSolo').onclick=()=>{Snd.wake();hostGame(false)};$('online').onclick=()=>go('pub');$('make').onclick=()=>go('make');$('makeY').onclick=()=>go('make','',true);$('yard').onclick=()=>{Snd.wake();hostGame(false,'',0,true)};$('swapB').onclick=()=>{pause(false);if(G.free)ask({t:'swap'});else if(G.host)swap(mine());else Net.up?.send({t:'swap'})};
$('joinB').onclick=()=>{const c=$('code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length===6)go('join',c);else $('code').focus()};
$('copy').onclick=async()=>{const u=location.origin+location.pathname+'?ward='+G.code;try{await navigator.clipboard.writeText(u);$('copy').textContent='Copied'}catch{$('copy').textContent=G.code}};
$('role').addEventListener('click',e=>{const v=e.target.dataset.v;if(v){cfg.role=v;store.set('role',v);roles()}});const roles=()=>[...$('role').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===cfg.role));roles();
function seg(id,key,after){const box=$(id),up=()=>[...box.children].forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===cfg[key]));box.addEventListener('click',e=>{if(e.target.dataset.v){cfg[key]=+e.target.dataset.v;store.set(key,cfg[key]);for(const s of document.querySelectorAll(`[data-seg=${key}]`))[...s.children].forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===cfg[key]))}});box.dataset.seg=key;up()}
seg('place','place');seg('beast','beast');seg('fear','fear');seg('fear2','fear');seg('gfx','gfx');$('gfx').addEventListener('click',()=>gfx());
function masks(){const box=$('masks');box.textContent='';$('lvl').textContent='Level '+level()+'. '+prog.xp+' XP';MASKS.forEach(([n,l],i)=>{const b=document.createElement('button');b.textContent=level()>=l?n:n+' (level '+l+')';b.disabled=level()<l;b.setAttribute('aria-pressed',prog.mask===i);b.onclick=()=>{prog.mask=i;save();masks()};box.append(b)})}
function menuInfo(){const n=nightly(),done=prog.lastNight===n.day;$('nightI').textContent=THEMES[n.theme].name+', '+MODS[n.mod].toLowerCase()+(done?'. Survived. Streak '+prog.streak:'')}
$('night').onclick=()=>{Snd.wake();hostGame(false,'',today())};
$('rcopy').onclick=async()=>{const n=nightly(G.night),t=`Hollow Ward, tonight's shift: ${THEMES[n.theme].name}, ${MODS[n.mod].toLowerCase()}. ${prog.lastNight===G.night?'I got out. Streak '+prog.streak:'It got me'}.`;try{await navigator.clipboard.writeText(t);$('rcopy').textContent='Copied'}catch{$('rcopy').textContent='Could not copy'}setTimeout(()=>$('rcopy').textContent='Copy result',2000)};
$('warnB').onclick=()=>{Snd.wake();store.set('warned',1);show(invite?'priv':'menu')};
document.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>{$('chatin').value=b.textContent;$('chatbar').requestSubmit()});
$('name').value=cfg.name;$('name').oninput=e=>{cfg.name=clean(str(e.target.value,14)).trim()||'Subject';store.set('name',cfg.name)};
SUITS.forEach((c,i)=>{const b=document.createElement('button');b.style.backgroundColor=c;b.ariaLabel='Suit '+(i+1);b.onclick=()=>{cfg.suit=i;store.set('suit',i);[...$('suits').children].forEach((x,j)=>x.setAttribute('aria-pressed',i===j))};b.setAttribute('aria-pressed',i===cfg.suit);$('suits').append(b)});
for(const k of ['sens','bright','vol']){$(k).value=cfg[k];$(k).oninput=e=>{cfg[k]=+e.target.value;store.set(k,cfg[k]);apply()}}$('calm').checked=cfg.calm;$('calm').onchange=e=>{cfg.calm=e.target.checked;store.set('calm',cfg.calm);apply()};$('simple').checked=cfg.simple;$('simple').onchange=e=>{cfg.simple=e.target.checked;store.set('simple',cfg.simple)};$('clean').checked=cfg.clean;$('clean').onchange=e=>{cfg.clean=e.target.checked;store.set('clean',cfg.clean);apply()};
function apply(){Snd.set(cfg.vol/10);calm=cfg.calm;document.body.classList.toggle('clean',cfg.clean);document.body.classList.toggle('calm',cfg.calm)}apply();
function openChat(){letGo();document.exitPointerLock?.();$('chatbar').hidden=false;$('chatin').focus()}
$('chat').onclick=()=>$('chatbar').hidden?openChat():$('chatbar').hidden=true;
$('chatbar').onsubmit=e=>{e.preventDefault();const t=clean(str($('chatin').value,120)).trim();$('chatin').value='';$('chatin').blur();$('chatbar').hidden=true;if(!t)return;if(G.host)shout(mine(),t);else Net.up?.send({t:'chat',m:t})};
$('mic').onclick=async()=>{const b=$('mic');if(Net.mic){Net.micOff();b.className='';b.textContent='Mic off'}else try{b.textContent='...';await Net.micOn();b.className='on';b.textContent='Mic on'}catch{b.textContent='Mic off';feed('','The mic is blocked. Allow it in your browser settings.')}};
$('who').onclick=()=>{letGo();document.exitPointerLock?.();show('people');people()};$('peopleX').onclick=()=>show('');
function people(){const box=$('plist');box.textContent='';for(const e of G.pl.values()){const d=document.createElement('div');d.className='pl';const s=document.createElement('span');s.textContent=e.n;const m=document.createElement('small');m.textContent=e.id===G.my?'You':e.bot?'AI player':e.u in friends?'Friends':'Player';s.append(m);d.append(s);
 const btn=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{f();onMeta();people()};d.append(b)};
 if(!e.bot&&e.id!==G.my){btn(e.u in friends?'Unfriend':asked.has(e.u)?'Asked':'Add friend',()=>befriend(e));const pid=e.pid||hostPid();btn(Net.muted.has(pid)?'Unmute':'Mute',()=>{const on=!Net.muted.has(pid);Net.mute(pid,on);on?Net.muted.add(e.pid||'x'):Net.muted.delete(e.pid||'x')});if(G.host)btn('Kick',()=>{e.conn?.close();dropClient(e.conn)})}box.append(d)}}

/* ---------- Your own body ---------- */
function meTick(dt){const m=mine();if(!m)return;for(const k in me.cd)me.cd[k]-=dt;me.frozen-=dt;me.senseT-=dt;inp.jump-=dt;me.air=(me.air||0)-dt;
 const busy=paused||m.st!=='a'||me.frozen>0;let x=inp.x+inp.gx+(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),y=inp.y+inp.gy+(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}if(busy)x=y=0;
 const flat=Math.hypot(me.v.x,me.v.z),mon=me.role==='m';me.run=clamp(me.run+(l>.85&&!busy&&flat>3.6?dt/(mon?2.6:1.5):-dt*2.2),0,1);if((me.flowT-=dt)<0){me.flow=0;$('trick').style.opacity=0}
 if(me.hide!=null)x=y=0;inp.slide-=dt;me.slcd=(me.slcd||0)-dt;const sp=(mon?(MON_WALK+(MON_RUN-MON_WALK)*me.run)*KINDS[G.kind].sp:WALK+(RUN-WALK)*me.run)*(1+me.flow*.02)*speedMul()*glueMul(me)*(me.perk==='sprint'?1.09:me.perk==='haste'?1.07:1)*(me.fuse?.88:1),s=Math.sin(me.yaw),c=Math.cos(me.yaw);let wx=(x*c+y*s)*sp,wz=(-x*s+y*c)*sp;
 if(me.air>0){wx=me.v.x;wz=me.v.z}
 me.climb=!busy&&(inp.climb||inp.gclimb||keys.ShiftLeft||keys.ShiftRight);if(cfg.arms){[wx,wz]=armMove(dt,busy||me.hide!=null,wx,wz);me.pitch+=((me.climbing?.45:me.swing?.2:-.04)-me.pitch)*Math.min(1,4*dt)}
 if(me.hide!=null)inp.slide=inp.jump=0;if(inp.slide>0&&!busy&&!mon&&me.ground&&me.slide<=0&&me.slcd<=0&&(flat>2.5||l>.5)){const dx=flat>2.5?me.v.x/flat:wx/sp,dz=flat>2.5?me.v.z/flat:wz/sp,q=clamp(flat+2.4,8,12.5);me.v.x=dx*q;me.v.z=dz*q;me.slide=me.perk==='long'?1.15:.7;me.slcd=1.15;inp.slide=0;me.trick('Slide');Snd.hiss(500,.5,.2,1,0,200)}
 if(inp.jump>0&&!busy&&!mon&&!inPipe(me.p)){if(me.ground){me.v.y=JUMP;inp.jump=0;if(me.slide>0){me.slide=0;me.v.x*=1.08;me.v.z*=1.08;me.v.y=JUMP*1.04;me.trick('Long jump')}}else if(me.wall&&!me.swing&&me.stam>.12){me.v.x+=me.wall.x*5.5;me.v.z+=me.wall.z*5.5;me.v.y=7.2;me.stam-=.12;me.wr=Math.max(me.wr,.7);me.wrOn=false;inp.jump=0;me.vault=null;me.trick('Wall kick')}else if(me.perk==='dbl'&&!me.dj&&!me.swing&&!me.zip&&me.coyote<=0){me.dj=true;me.v.y=JUMP*.95;inp.jump=0;me.trick('Double jump');FX.puff(me.p,6,[.6,.7,.8],.12,.3)}}
 me.coyote=me.ground?.12:(me.coyote||0)-dt;if(me.ground)me.dj=false;
 // breaker in reach
 let nb=-1;if(me.role==='s'&&m.st==='a')if(!JOBS[G.job].own)breakers.forEach((b,i)=>{if(G.br[i]<1&&b.p.distanceTo(me.p)<2.8)nb=i});me.nb=nb;me.using=nb>=0&&!busy&&(JOBS[G.job].touch||inp.use||inp.guse||keys.KeyE)&&!JOBS[G.job].own?nb:-1;if(me.using>=0&&!JOBS[G.job].touch)wx=wz=0;
 inp.tap=(inp.tap||0)-dt;const tap=inp.tap>0;if(!hideTick(dt,!busy&&(tap||inp.guse||!!keys.KeyE))){if(!me.vrHeld)move(me,wx,wz,dt)}m.hid=me.hide!=null;if(G.free&&me.role==='m'&&me.p.z>77)me.p.z=77;m.yaw=me.yaw;m.pitch=me.pitch;m.ground=me.ground;m.climbing=me.climbing;m.swing=me.swing||me.zipP;m.plant=cfg.arms&&!me.swing&&!me.zipP?me.plant:null;m.slid=me.slide>0;m.rp.copy(me.p);
 if(G.host){m.p.copy(me.p);m.using=me.using}
 else if((me.sendT=(me.sendT||0)-dt)<=0&&Net.up?.open){me.sendT=.06;const r=x=>Math.round(x*100)/100;Net.up.send({t:'s',d:[r(me.p.x),r(me.p.y),r(me.p.z),r(me.yaw),r(me.pitch),bits(me),me.using]})}}

/* ---------- Drawing ---------- */
const menuMon={...body(),rp:V(),yaw:Math.PI/2*-1,pitch:0,av:null};let menuStep=0,menuT=0,menuDark=0;
const eye=V();let heartT=0,growlT=3,stepPh=0,clankT=6,quality=1.5,slow=0,panic=0;
function drawMenu(dt){if(mapSeed!==0||mapTheme!==0||mapLob)buildMap(0,0);dust.visible=true;eye.copy(cam.position);if(cam.fov!==(W<H?84:70)){cam.fov=W<H?84:70;cam.updateProjectionMatrix()}$('slats').hidden=true;$('white').style.opacity=0;menuMon.av??=makeAvatar('m','#b7a896',false);menuMon.av.tag.visible=false;for(const o of [menuMon.av.root,...menuMon.av.arms.flatMap(a=>[a.up,a.fo,a.el,a.hand])])o.visible=true;
 menuT-=dt;if(menuT<=0){if(menuDark>0){menuDark=0;menuStep=(menuStep+1)%6;menuT=rnd(2.4,4.5)}else{menuDark=1;menuT=cfg.calm?.6:.22;Snd.ac&&Snd.clank()}}
 const x=[30,34,38,42,45.5,24][menuStep];menuMon.rp.set(x,RAD,40+(menuStep===4?.5:0));menuMon.p=menuMon.rp;menuMon.yaw=-Math.PI/2;if(menuDark)menuMon.av.last=null;pose(menuMon,dt,clock,eye);
 cam.position.set(49.2,1.55+Math.sin(clock*.8)*.03,40.2);cam.rotation.set(Math.sin(clock*.5)*.02,Math.PI/2+Math.sin(clock*.31)*.05,0,'YXZ');torch.intensity=menuDark?0:1.5;hemi.intensity=menuDark?.02:.16+cfg.bright*.05;$('red').style.opacity=.15;$('black').style.opacity=menuDark?.75:0;lights(clock,cam.position,0,menuDark>0)}
function hideMenuMon(){if(menuMon.av)for(const o of [menuMon.av.root,...menuMon.av.arms.flatMap(a=>[a.up,a.fo,a.el,a.hand])])o.visible=false}
function drawGame(dt){hideMenuMon();const m=mine();if(!m)return;const mon=me.role==='m',ghost=m.st==='e';
 me.low=(me.low||0)+((me.slide>0?.55:0)-(me.low||0))*Math.min(1,14*dt);me.tilt=(me.tilt||0)+((me.wallrun||0)*.2-(me.tilt||0))*Math.min(1,9*dt);const wide=(W<H?84:70)+(cfg.calm?4:12)*me.run+me.flow;if(!VR.on){cam.fov+=(wide-cam.fov)*Math.min(1,6*dt);cam.updateProjectionMatrix()}
 eye.copy(me.p).add(V(0,mon?KINDS[G.kind].eye:.75-me.low,0));if(ghost){const l=alive().filter(e=>e.id!==G.my),w=l[Math.floor(clock/12)%Math.max(1,l.length)];if(w)eye.copy(w.rp).add(V(0,w.role==='m'?1.9:1,0)),me.yaw+=Math.atan2(Math.sin(w.yaw-me.yaw),Math.cos(w.yaw-me.yaw))*dt*3}
 for(const e of G.pl.values()){if(!e.av)continue;const own=e.id===G.my;if(!own){if(e.rp.distanceTo(e.p)>5){e.rp.copy(e.p);e.av.last=null}else e.rp.lerp(e.p,G.host?1:Math.min(1,13*dt))}
  const vis=e.st!=='e'&&!e.hid&&!(!own&&e.vanish>0)&&!(ghost&&e.rp.distanceTo(eye)<1.6),old=Math.floor(e.av.ph/Math.PI);pose(e,dt,clock,eye);e.av.root.visible=vis;for(const a of e.av.arms)for(const o of [a.up,a.fo,a.el,a.hand])o.visible=vis;
  e.av.mark.visible=!own&&e.role==='s'&&mon&&me.senseT>0;if(own)for(const o of e.av.root.children)o.visible=e.emT>0&&o!==e.av.tag&&o!==e.av.mark;
  if(Math.floor(e.av.ph/Math.PI)!==old&&(e.ground||e.climbing)&&vis){const d=own?0:e.rp.distanceTo(me.p);Snd.step((e.role==='m'?.32:.16)*Math.max(0,1-d/20)*(own?.6:1),e.role==='m');if(d<12&&e.ground){if(theme.water){FX.splash(e.rp,6);Snd.hiss(1300,.16,.09*Math.max(0,1-d/12),1,0,500)}else if(e.slid||Math.random()<.35)FX.puff(V(e.rp.x,.1,e.rp.z),e.slid?4:1,undefined,.06,.25)}}}
 const sp=Math.hypot(me.v.x,me.v.z),ph=m.av?.ph||0;if(VR.on)cam.position.set(0,0,0);else{cam.position.copy(eye);cam.position.y+=ghost?0:Math.abs(Math.sin(ph))*.07*Math.min(1,sp/4);cam.rotation.set(me.pitch,me.yaw,Math.sin(ph)*.018*Math.min(1,sp/4)+me.tilt,'YXZ');if(m.emT>0){cam.position.addScaledVector(V(Math.sin(me.yaw),0,Math.cos(me.yaw)),-2.7);cam.position.y+=.35;cam.rotation.set(-.12,me.yaw+Math.PI,0,'YXZ')}}
 if(!drawScare(dt)){
 // fear
 let d=99;if(!mon)for(const e of alive('m'))d=Math.min(d,e.rp.distanceTo(me.p));panic+=((d<16?1-d/16:0)-panic)*Math.min(1,3*dt);
 if(!mon&&G.phase==='hunt'&&m.st==='a'){heartT-=dt;if(heartT<=0&&d<18){Snd.heart(.12+panic*.5);rumble(90,.15+panic*.5);heartT=1.15-panic*.72}growlT-=dt;if(growlT<=0){growlT=rnd(3,7);if(d<22)Snd.growl(.04+panic*.32)}}
 clankT-=dt;if(clankT<=0){clankT=rnd(7,19);if(!G.yard)Snd.clank()}
 const dead=G.phase==='hunt'&&HUNT-G.t<1.1,near=d;lights(clock,eye,panic,dead);
 torch.intensity=ghost?0:mon?.25:((G.mod==='dead'?(Math.sin(clock*2.1)+Math.sin(clock*5.3)>.9?.15:.95):1.7)*(panic>.45&&!calm&&Math.sin(clock*31)+Math.sin(clock*17)>1.5?.25:1));torch.color.set(mon?0xff6a50:0xfff0d0);hemi.intensity=(mon?.22:.06)+cfg.bright*(mon?.07:.052);hemi.color.set(G.wx==='gas'?0x9fdc6a:mon?0xd0806a:0xa9c7b4);if(me.perk==='eyes'&&!mon)hemi.intensity+=.3;if(inLobby(me.p)){hemi.intensity+=.32;hemi.color.set(0xe8c490)}
 if(G.yard)yardLight(dt);
 $('red').style.opacity=G.yard?0:mon?.4:Math.min(.75,panic*.8);$('black').style.opacity=me.frozen>0&&mon&&G.phase==='hunt'?Math.min(.88,me.frozen*.6):dead?.6:0;
 drawExtras(dt,near);funTick(dt)}else torch.intensity=.5;trails(dt);
 white=Math.max(0,white-dt*.8);$('white').style.opacity=Math.min(.95,white);$('slats').hidden=me.hide==null;
 // world state
 if(!G.yard)breakers.forEach((b,i)=>{const v=G.br[i]||0;if(b.draw){b.draw(v);return}b.bulb.material.color.set(v>=1?0x35ff6a:0xff1808);b.lever.rotation.x=-.8+v*1.6;b.lever.position.y=.2-v*.35});hud(m,mon,ghost)}
let hudKey='';
function hud(m,mon,ghost){const s=Math.max(0,Math.ceil(G.t)),done=G.br.filter(x=>x>=1).length,left=[...G.pl.values()].filter(e=>e.role==='s'&&e.st==='a').length;
 if(G.yard){const c=(course.on?fmt(course.t):prog.yard?'Best '+fmt(prog.yard):'The Yard'),t=mon?'Tag someone to swap':course.on?`Ring ${course.i} of ${rings.length-1}`:'Gold ring starts a race';$('clock').textContent=c;$('goal').textContent=t;hudKey=''}
 const g=G.phase==='wait'?'Starts soon':G.phase==='end'?'Next round soon':ghost?'You escaped. Watching the others':mon?(me.frozen>0?'Let them run':`Hunt them. ${left} left`):jobText(),k=s+g;
 if(G.free){const h=inLobby(me.p);$('clock').textContent=h?'Lobby':theme.name;$('goal').textContent=h?'The tunnel leads to '+theme.name:mon?'Hunt them':jobText();hudKey=''}
 if(!G.yard&&!G.free&&k!==hudKey){hudKey=k;$('clock').textContent=(s/60|0)+':'+String(s%60).padStart(2,'0');$('goal').textContent=g}
 if(mon)for(const n of ['claw','pounce','sense'])$(n).classList.toggle('cool',me.cd[n]>0);else{me.nl=me.nb<0?nearLocker():-1;me.lb=G.free?lobbyNear():null;$('use').hidden=me.nb<0&&!inp.use&&me.nl<0&&!me.lb;$('use').textContent=me.lb?me.lb.t:me.hide!=null?'LEAVE':me.nb<0&&me.nl>=0?'HIDE':'USE';$('itemB').hidden=!me.item&&!G.yard;$('itemB').textContent=G.yard?'RESET':ITEM[me.item]||'';$('use').classList.toggle('hot',me.nb>=0);$('bar').firstChild.style.width=me.stam*100+'%';$('bar').style.opacity=me.stam<.99?1:0}
 $('work').hidden=!(me.using>=0);if(me.using>=0)$('work').querySelector('i').style.width=G.br[me.using]*100+'%'}
let W=0,H=0,last=0,Q=0;
function size(){if(VR.on)return;if(W===innerWidth&&H===innerHeight&&Q===quality)return;W=innerWidth;H=innerHeight;Q=quality;gl.setPixelRatio(Math.min(devicePixelRatio,quality));gl.setSize(W,H,false);cam.aspect=W/H;cam.fov=W<H?84:70;cam.updateProjectionMatrix();if(stickId===null)stickHome()}
function sim(dt){clock+=dt;gamepad(dt);if(!G.on)return;if(paused&&!G.online)return;if(G.host)hostTick(dt);if(!G.yard){const open=G.phase!=='wait'&&G.br.every(x=>x>=1);if(open!==G.open){G.open=open;setExit(open)}}meTick(dt);if(G.yard)course.tick(dt);if(G.free)lobbyTick();if(!G.host&&Net.up&&performance.now()-Net.seen>14000)hostGone()}
function frame(t,xf){const raw=(t-last)/1000||.016,dt=Math.min(.05,raw);last=t;size();
 // drop detail on slow phones
 slow+=((raw>.03?1:0)-slow)*.02;if(slow>.8&&!document.hidden&&!VR.on&&cfg.gfx===0){slow=.2;if(quality>1.1)quality=1;else if(Post.on)Post.set(false);else if(torch.castShadow)torch.castShadow=false;else if(quality>.8)quality=.75}
 VR.read(dt,xf);sim(dt);if(G.on)drawGame(dt);else drawMenu(dt);if(VR.on)VR.place(dt);if(sayT>0&&(sayT-=dt)<=0)$('say').style.opacity=0;if(G.on)FX.tick(paused&&!G.online?0:dt,eye);else FX.tick(dt,cam.position);Post.render()}
document.addEventListener('visibilitychange',()=>{letGo();if(document.hidden&&G.on&&!G.online)pause(true)});

/* ---------- PS5, Xbox and other controllers ---------- */
let gpOn=false,gpPrev=[],gpNav=0;
function gamepad(dt){if(VR.on)return;let g;try{g=[...navigator.getGamepads()].find(p=>p&&p.connected&&p.buttons.length>9)}catch{}
 if(!g){if(gpOn){gpOn=false;gpPrev=[];inp.gx=inp.gy=0;inp.gclimb=inp.guse=false;document.body.classList.remove('gp');if(G.on&&!paused){feed('','Controller disconnected');if(!G.online)pause(true)}}return}
 const b=g.buttons.map(x=>x.pressed||x.value>.4),hit=i=>b[i]&&!gpPrev[i],dz=v=>Math.abs(v)<.16?0:(v-Math.sign(v)*.16)/.84,[ax,ay,rx,ry]=[0,1,2,3].map(i=>dz(g.axes[i]||0));
 if(!gpOn&&(b.some(Boolean)||ax||ay||rx||ry)){gpOn=true;document.body.classList.add('gp');if(G.on)feed('','Controller connected')}
 if(gpOn){const open=PAGES.find(p=>!$(p).hidden);
  if(open){inp.gx=inp.gy=0;inp.gclimb=inp.guse=false;gpNav-=dt;const v=b[13]||ay>.5?1:b[12]||ay<-.5?-1:0,h=b[15]||ax>.5?1:b[14]||ax<-.5?-1:0,l=[...$(open).querySelectorAll('button,input')].filter(x=>!x.disabled&&x.offsetParent),cur=document.activeElement;if(!v&&!h)gpNav=0;
   if((v||h)&&gpNav<=0){gpNav=.22;if(h&&cur.type==='range'){cur.value=+cur.value+h;cur.dispatchEvent(new Event('input'))}else{const i=l.indexOf(cur);const n=l[i<0?0:(i+(v||h)+l.length)%l.length];n?.focus();n?.scrollIntoView({block:'nearest'})}}
   if(hit(0)){if(l.includes(cur))cur.click();else l[0]?.focus()}
   if(hit(1)||hit(9)&&G.on){if(open==='pause')pause(false);else if(open==='people')show('');else if(open==='wait')$('cancel').click();else if(open!=='menu')show(open==='set'?'back':'menu')}}
  else if(G.on){inp.gx=ax;inp.gy=ay;turn(rx*Math.abs(rx)*dt*2900,ry*Math.abs(ry)*dt*2300);
   if(!$('ask').hidden&&(hit(12)||hit(13))){$(hit(12)?'askY':'askN').click()}else if(perkT>0){for(const [b,i] of [[14,0],[12,1],[15,2]])if(hit(b))takePerk(i)}else if(hit(13))emote(Math.random()*4|0);
   if(me.role==='m'){inp.gclimb=inp.guse=false;if(hit(7)||hit(5))doClaw();if(hit(0))doPounce();if(hit(3))doSense()}
   else{if(hit(0))inp.jump=.15;if(hit(1))inp.slide=.18;if(hit(3))itemPress();inp.gclimb=b[7]||b[6]||b[5];inp.guse=b[2]}
   if(hit(9))pause(true);if(hit(8))$('who').click();if(hit(11)&&!$('mic').hidden)$('mic').click()}}
 gpPrev=b;gpPad=g}
let gpPad=null;function rumble(ms,k){if(gpOn)try{gpPad.vibrationActuator?.playEffect('dual-rumble',{duration:ms,strongMagnitude:k,weakMagnitude:k})?.catch?.(()=>{})}catch{}}

/* ---------- Friend requests ---------- */
const asked=new Set();let askFrom=null,askQ=[];
function sendTo(m){if(G.host)friendMsg(mine(),m);else Net.up?.send(m)}
function friendMsg(from,m){const to=G.pl.get(m.to);if(!to||to.bot||to===from)return;const o={t:m.t,id:from.id};if(to.id===G.my)gotFriend(o);else if(to.conn?.open)to.conn.send(o)}
function gotFriend(m){const e=G.pl.get(m.id);if(!e||e.bot||!e.u)return;if(m.t==='fa'){if(asked.delete(e.u)){friends[e.u]=e.n;store.set('friends',friends);feed('',e.n+' is now your friend');onMeta()}return}
 if(e.u in friends){sendTo({t:'fa',to:e.id});return}if(Net.muted.has(e.pid||'x')||askQ.includes(e.id)||askFrom===e.id)return;askQ.push(e.id);nextAsk()}
function nextAsk(){if(askFrom!==null)return;const e=G.pl.get(askQ.shift());if(!e){$('ask').hidden=true;if(askQ.length)nextAsk();return}askFrom=e.id;$('ask').firstChild.textContent=e.n+' wants to be friends';$('ask').hidden=false}
function answer(y){const e=G.pl.get(askFrom);askFrom=null;$('ask').hidden=true;if(y&&e){friends[e.u]=e.n;store.set('friends',friends);sendTo({t:'fa',to:e.id});onMeta()}nextAsk()}
$('askY').onclick=()=>answer(true);$('askN').onclick=()=>answer(false);
function befriend(e){if(e.u in friends){delete friends[e.u];store.set('friends',friends)}else{asked.add(e.u);sendTo({t:'fr',to:e.id});feed('','Friend request sent to '+e.n)}}

setInterval(()=>{if(document.hidden&&G.host&&G.online)for(let i=0;i<20;i++)sim(.05)},1000); // keeps the ward alive if the host switches apps for a moment
const invite=new URLSearchParams(location.search).get('ward');if(invite)$('code').value=invite.toUpperCase().slice(0,6);
window.hollow={G,me,sim,hostGame,leave,Net,move,event};
setTimeout(()=>show(store.get('warned',0)?invite?'priv':'menu':'warn'));
/* film grain */
{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),d=g.createImageData(128,128);for(let i=0;i<d.data.length;i+=4){d.data[i]=d.data[i+1]=d.data[i+2]=Math.random()*255;d.data[i+3]=255}g.putImageData(d,0,0);$('grain').style.backgroundImage=`url(${c.toDataURL()})`;$('grain').style.mixBlendMode='overlay'}
