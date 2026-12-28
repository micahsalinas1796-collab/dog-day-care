/* Rules, AI, controls and screens. Whoever hosts (or plays alone) runs the round for everyone. */
const $=id=>document.getElementById(id);
const store={get(k,d){try{return JSON.parse(localStorage.getItem('hollow.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('hollow.'+k,JSON.stringify(v))}catch{}}};
/* ---------- Tuning ---------- */
const WALK=5.3,MON_WALK=5.8,AI_WALK=4.5,AI_MON=5.05,JUMP=8.1,HUNT=240,HEAD_START=8,FIX_TIME=5,CLAW_REACH=2.7,FILL_TO=6;
const BOT_NAMES=['Milo','Reese','Quinn','Sasha','Jude','Wren','Ash','Nico','Remy','Blake'];

const cfg={name:store.get('name',''),suit:store.get('suit',0),sens:store.get('sens',6),bright:store.get('bright',5),vol:store.get('vol',7),calm:store.get('calm',matchMedia('(prefers-reduced-motion:reduce)').matches),role:store.get('role','s'),uid:store.get('uid',null)};
if(!cfg.uid){cfg.uid=Math.random().toString(36).slice(2,12);store.set('uid',cfg.uid)}if(!cfg.name)cfg.name='Subject'+(10+Math.random()*89|0);
let friends=store.get('friends',{});
const G={on:false,host:false,online:false,code:'',phase:'wait',t:0,br:[0,0,0,0],pl:new Map(),my:0,next:1,snapT:0,why:''};
const body=()=>({p:V(0,RAD,0),v:V(),ground:true,wall:null,stam:1,climb:false,climbing:false,vault:null});
const me={...body(),role:'s',yaw:0,pitch:0,cd:{claw:0,pounce:0,sense:0},using:-1,frozen:0,senseT:0};
const mine=()=>G.pl.get(G.my);
let clock=0,scare=0,sayT=0,spect=0,paused=false;

/* ---------- Players ---------- */
function addPl(o){const e={...body(),st:'a',role:'s',yaw:0,pitch:0,using:-1,rp:V(0,RAD,0),clawT:0,turnT:0,frozen:0,...o};G.pl.set(e.id,e);return e}
function look(e){const own=e.id===G.my,color=e.role==='m'?'#b7a896':SUITS[e.c]||SUITS[0];if(!e.av||e.av.role!==e.role||e.av.own!==own||e.av.color!==color){e.av?.free();e.av=makeAvatar(e.role,color,own);e.tagged=''}
 const fr=!e.bot&&e.u in friends,name=e.n+(e.bot?' (AI)':''),k=name+fr+e.role;if(!own&&e.tagged!==k){e.tagged=k;nameTag(e.av,name,fr,e.role==='m')}}
function rmPl(id){const e=G.pl.get(id);e?.av?.free();G.pl.delete(id)}
const alive=r=>[...G.pl.values()].filter(e=>e.st==='a'&&(!r||e.role===r));

/* ---------- Host: the round ---------- */
const metaOf=e=>({id:e.id,n:e.n,c:e.c,u:e.u,bot:!!e.bot,role:e.role,st:e.st,pid:e.pid||''});
function sendMeta(){if(!G.host)return;Net.all({t:'meta',l:[...G.pl.values()].map(metaOf),host:G.my});onMeta()}
function onMeta(){for(const e of G.pl.values())look(e);const m=mine();if(m){if(m.role!==me.role){me.role=m.role;me.cd={claw:0,pounce:0,sense:0}}}pads();Net.callAll();if(!$('people').hidden)people()}
function fill(){const real=[...G.pl.values()].filter(e=>!e.bot).length,bots=[...G.pl.values()].filter(e=>e.bot);let want=Math.max(0,FILL_TO-real);while(bots.length>want)rmPl(bots.pop().id);
 while(bots.length<want){const used=[...G.pl.values()].map(e=>e.n),n=BOT_NAMES.filter(x=>!used.includes(x));bots.push(addPl({id:G.next++,n:n[Math.random()*n.length|0],c:Math.random()*SUITS.length|0,u:'',bot:true}))}}
function place(e,ch){const l=cellsOf(ch),[c,r]=l[Math.random()*l.length|0];const p=[c*CELL+rnd(-.8,.8),RAD,r*CELL+rnd(-.8,.8)];e.p.set(...p);e.rp.copy(e.p);e.v.set(0,0,0);e.yaw=ch==='M'?.8:Math.PI;return p}
function tell(e,m){if(e.id===G.my)event(m);else if(e.conn?.open)e.conn.send(m)}
function toAll(m){Net.all(m);event(m)}
function round(){fill();G.phase='hunt';G.t=HUNT;G.br=[0,0,0,0];
 const l=[...G.pl.values()];let mon;if(!G.online&&cfg.role!=='r')mon=cfg.role==='m'?mine():l.find(e=>e.bot);else{const least=Math.min(...l.map(e=>e.was||0)),o=l.filter(e=>(e.was||0)===least);mon=o[Math.random()*o.length|0]}
 mon.was=(mon.was||0)+1;for(const e of l){e.role=e===mon?'m':'s';e.st='a';e.turnT=0;e.using=-1;e.frozen=e===mon?HEAD_START:0;e.ai=null;const p=place(e,e.role==='m'?'M':'S');e.warp=1;tell(e,{t:'ev',k:'spawn',p,yaw:e.yaw,f:e.frozen})}
 sendMeta();toAll({t:'ev',k:'round'})}
function finish(why){G.phase='end';G.t=9;toAll({t:'ev',k:'end',why,l:[...G.pl.values()].filter(e=>e.st==='e').map(e=>e.n)})}
function claw(m){if(G.phase!=='hunt'||m.role!=='m'||m.st!=='a'||m.frozen>0||m.clawT>0)return;m.clawT=.9;toAll({t:'ev',k:'claw',id:m.id});
 const v=alive('s').filter(e=>e.p.distanceTo(m.p)<CLAW_REACH&&sees(e.p,m.p)).sort((a,b)=>a.p.distanceTo(m.p)-b.p.distanceTo(m.p))[0];
 if(v){v.st='c';v.turnT=2.6;v.using=-1;v.v.set(0,0,0);toAll({t:'ev',k:'got',id:v.id,by:m.id});sendMeta()}}
function hostTick(dt){
 G.t-=dt;if(G.phase==='wait'){if(G.t<=0)round()}else if(G.phase==='end'){if(G.t<=0)round()}
 for(const e of G.pl.values()){e.clawT-=dt;e.frozen-=dt;if(e.st==='c'&&(e.turnT-=dt)<=0){e.st='a';e.role='m';e.frozen=2;e.ai=null;tell(e,{t:'ev',k:'turn'});sendMeta()}if(e.bot&&e.st==='a'&&G.phase!=='end')think(e,dt)}
 if(G.phase==='hunt'){
  G.br.forEach((v,i)=>{if(v>=1)return;let rate=0;for(const e of alive('s'))if(e.using===i&&e.p.distanceTo(breakers[i].p)<3)rate+=e.bot?.45:1;if(rate){G.br[i]=Math.min(1,v+rate*dt/FIX_TIME);if(G.br[i]>=1)toAll({t:'ev',k:'power',left:G.br.filter(x=>x<1).length})}});
  if(G.br.every(x=>x>=1)){const [c,r]=cellsOf('E')[0];for(const e of alive('s'))if(e.p.x>c*CELL-.9&&Math.abs(e.p.z-r*CELL)<2.4){e.st='e';toAll({t:'ev',k:'out',id:e.id});sendMeta()}}
  const left=[...G.pl.values()].some(e=>e.role==='s'&&e.st!=='e');
  if(!alive('m').length&&![...G.pl.values()].some(e=>e.st==='c'))round();
  else if(!left)finish([...G.pl.values()].some(e=>e.st==='e')?'out':'dead');else if(G.t<=0)finish('time')}
 if(G.online&&(G.snapT-=dt)<=0){G.snapT=.075;const r=x=>Math.round(x*100)/100;Net.all({t:'snap',ph:G.phase,tm:r(G.t),br:G.br.map(r),l:[...G.pl.values()].map(e=>[e.id,r(e.p.x),r(e.p.y),r(e.p.z),r(e.yaw),r(e.pitch),(e.ground?1:0)|(e.climbing?2:0)])})
  for(const [c,s] of Net.conns)if(performance.now()-s.seen>14000){c.close();dropClient(c)}}}

/* ---------- AI ---------- */
function think(e,dt){const a=e.ai??={t:0,seen:0,goal:null,last:e.p.clone(),st:0,side:0};let sp=e.role==='m'?AI_MON:AI_WALK,wx=0,wz=0;e.using=-1;e.climb=false;
 if(e.role==='m'&&e.frozen>0){move(e,0,0,dt);return}
 let danger=null;
 if(e.role==='m'){a.look=(a.look||0)-dt;if(a.look<=0){a.look=.25;const s=alive('s').map(o=>[o,o.p.distanceTo(e.p)]).filter(([o,d])=>d<7||d<24&&sees(o.p,e.p)).sort((x,y)=>x[1]-y[1])[0];if(s){a.who=s[0];a.seen=4}}a.seen-=.0001+dt;
  if(a.who&&(a.who.st!=='a'||a.who.role!=='s'||a.seen<=0))a.who=null;
  if(a.who){a.goal=cellOf(a.who.p);const d=a.who.p.distanceTo(e.p);if(d<2.3&&e.clawT<=0)claw(e);if(d<7&&d>3.5&&e.ground&&Math.random()<dt*.35){e.v.y=5;const f=a.who.p.clone().sub(e.p).setY(0).normalize();e.v.x=f.x*9;e.v.z=f.z*9}}
  else{sp*=.72;if(!a.goal||String(cellOf(e.p))===String(a.goal)){const u=breakers.filter((_,i)=>G.br[i]<1),near=Math.random()<.45&&u.length;a.goal=near?cellOf(u[Math.random()*u.length|0].p):rndCell()}}
 }else{
  danger=alive('m').filter(m=>m.frozen<=0).map(m=>[m,m.p.distanceTo(e.p)]).filter(([m,d])=>d<5||d<13&&sees(m.p,e.p)).sort((x,y)=>x[1]-y[1])[0]?.[0];
  if(danger)a.scared=1.8;a.scared=(a.scared||0)-dt;if(danger)a.from=cellOf(danger.p);
  if(a.scared<=0||!a.from){const open=G.br.every(x=>x>=1);if(open)a.goal=cellsOf('E')[0];else{if(a.b==null||G.br[a.b]>=1){const u=[0,1,2,3].filter(i=>G.br[i]<1);a.b=u[Math.random()*u.length|0]}a.goal=cellOf(breakers[a.b].p);if(e.p.distanceTo(breakers[a.b].p)<2.2){e.using=a.b;move(e,0,0,dt);return}}}}
 // choose the next cell to step into
 a.t-=dt;const [c,r]=cellOf(e.p);
 if(a.t<=0||!a.step||c===a.step[0]&&r===a.step[1]){a.t=.45;const flee=e.role==='s'&&a.scared>0&&a.from,f=field(...(flee?a.from:a.goal)),ns=[[c+1,r],[c-1,r],[c,r+1],[c,r-1]].filter(([x,y])=>walk(x,y)&&f[y*COLS+x]>=0).map(n=>[n,f[n[1]*COLS+n[0]]]);
  if(ns.length){ns.sort((x,y)=>flee?y[1]-x[1]:x[1]-y[1]);const ties=ns.filter(n=>n[1]===ns[0][1]);a.step=ties[Math.random()*ties.length|0][0]}else a.step=[c,r]}
 let tx=a.step[0]*CELL,tz=a.step[1]*CELL;
 if(a.who&&(a.who.p.distanceTo(e.p)<6&&sees(a.who.p,e.p))){tx=a.who.p.x;tz=a.who.p.z}else if(e.role==='s'&&a.goal&&c===a.goal[0]&&r===a.goal[1]&&a.scared<=0){const b=G.br.every(x=>x>=1)?{x:c*CELL+1,z:r*CELL}:breakers[a.b].p;tx=b.x;tz=b.z}
 a.st+=dt;if(a.st>1.3){if(a.last.distanceTo(e.p)<.6)a.jig=.7;a.last.copy(e.p);a.st=0}
 let ang=Math.atan2(tx-e.p.x,tz-e.p.z);if((a.jig=(a.jig||0)-dt)>0){ang+=a.jig>.35?2:-2;if(e.ground&&Math.random()<.1)e.v.y=e.role==='m'?6:JUMP}
 wx=Math.sin(ang)*sp;wz=Math.cos(ang)*sp;move(e,wx,wz,dt);const want=Math.atan2(-wx,-wz);e.yaw+=Math.atan2(Math.sin(want-e.yaw),Math.cos(want-e.yaw))*Math.min(1,8*dt)}
function rndCell(){for(;;){const c=Math.random()*COLS|0,r=Math.random()*ROWS|0;if(walk(c,r)&&at(c,r)!=='E')return[c,r]}}

/* ---------- Things that happen, on every device ---------- */
function say(t,s=2.4){$('say').textContent=t;$('say').style.opacity=1;sayT=s}
function event(m){const who=G.pl.get(m.id);
 if(m.k==='spawn'){me.p.set(...m.p);me.v.set(0,0,0);me.yaw=m.yaw;me.pitch=0;me.frozen=m.f;me.stam=1;me.senseT=0;me.using=-1;mine()?.rp.copy(me.p);if(mine()?.av)mine().av.last=null}
 if(m.k==='round')say(mine()?.role==='m'?'You are the monster':'It is awake. Find the breakers',3.4);
 if(m.k==='claw'&&who?.av){who.av.swipe=1;Snd.swipe(who.id===G.my?.3:.35*Math.max(0,1-who.rp.distanceTo(me.p)/16))}
 if(m.k==='got'){if(m.id===G.my){scare=1.7;Snd.scream();try{navigator.vibrate?.([80,40,300])}catch{}setTimeout(()=>G.on&&say('You are one of them now'),1700)}else{if(m.by===G.my)say('Caught '+who?.n);feed('',(who?.n||'Someone')+' was caught');Snd.growl(.35)}}
 if(m.k==='turn'){me.frozen=1;me.v.set(0,0,0)}
 if(m.k==='power'){Snd.power();if(m.left)say(m.left+(m.left>1?' breakers left':' breaker left'));else{say('The exit is open. Run');Snd.exit()}}
 if(m.k==='out'){if(m.id===G.my)say('You got out');feed('',(who?.n||'Someone')+' escaped')}
 if(m.k==='end'){const l=(m.l||[]).map(String);say(m.why==='dead'?'Nobody got out':m.why==='time'?'Time is up. You all stay here':'Escaped: '+l.join(', ').slice(0,90),6);Snd.growl(.5)}}
function feed(n,t){const p=document.createElement('p');if(n){const b=document.createElement('b');b.textContent=n+': ';p.append(b)}p.append(t);$('feed').append(p);while($('feed').children.length>6)$('feed').firstChild.remove();setTimeout(()=>p.remove(),14000)}

/* ---------- Messages between devices. Everything received is checked first. ---------- */
const num=(x,a,b)=>Number.isFinite(x)?clamp(x,a,b):0,str=(x,n)=>String(x??'').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g,'').slice(0,n);
const BAD=/f+u+c+k|sh[i1]t|b[i1]tch|n[i1]gg|f[a4]gg?|c[u]nt|r[e3]tard|p[o0]rn|wh[o0]re|sl[u]t|\br[a4]pe|\bkys\b|kill yourself/gi;
const clean=t=>{t=t.replace(BAD,m=>'*'.repeat(m.length));if(!Net.priv)t=t.replace(/(https?:\/\/|www\.)\S+|\S+\.(com|gg|net|io|me|org)\S*|\S+@\S+/gi,'[link]').replace(/(\d[\s().-]*){7,}/g,'[number]');return t};
const helloMsg=()=>({t:'hi',n:cfg.name,c:cfg.suit,u:cfg.uid});
function fromClient(c,m){if(!G.host||!m||typeof m!=='object')return;const s=Net.conns.get(c);
 if(!s){if(m.t!=='hi')return;if([...G.pl.values()].filter(e=>!e.bot).length>=MAX_PLAYERS){c.send({t:'full'});setTimeout(()=>c.close(),400);return}
  const e=addPl({id:G.next++,n:clean(str(m.n,14).trim())||'Subject',c:num(m.c,0,SUITS.length-1)|0,u:str(m.u,12),pid:c.peer,conn:c});Net.conns.set(c,{id:e.id,seen:performance.now(),chat:0});
  if(G.phase==='hunt'){const b=[...G.pl.values()].find(x=>x.bot&&x.role==='s');if(b)rmPl(b.id)}
  const p=place(e,'S');c.send({t:'wel',id:e.id,priv:Net.priv,ph:G.phase,tm:G.t,br:G.br});sendMeta();c.send({t:'ev',k:'spawn',p,yaw:e.yaw,f:0});sys(e.n+' joined');return}
 s.seen=performance.now();const e=G.pl.get(s.id);if(!e)return;
 if(m.t==='s'&&Array.isArray(m.d)&&e.st==='a'){const d=m.d,q=V(num(d[0],0,84),num(d[1],0,6),num(d[2],0,84));
  if(e.warp&&q.distanceTo(e.p)>4)return;e.warp=0; // ignores old positions sent before a new round
  if(q.distanceTo(e.p)<6&&at(...cellOf(q))!=='#'){e.p.copy(q);e.ground=!!(d[5]&1);e.climbing=!!(d[5]&2)}e.yaw=num(d[3],-1e4,1e4);e.pitch=num(d[4],-2,2);e.using=e.role==='s'?num(d[6],-1,3)|0:-1}
 if(m.t==='claw')claw(e);
 if(m.t==='chat'){const n=performance.now();if(n-s.chat<700)return;s.chat=n;const t=clean(str(m.m,120)).trim();if(t)shout(e,t)}}
function shout(e,t){Net.all({t:'chat',id:e.id,m:t});gotChat(e.id,t)}
function sys(t){Net.all({t:'sys',m:t});feed('',t)}
function gotChat(id,t){const e=G.pl.get(id);if(!e||Net.muted.has(e.pid||'x'))return;feed(e.n,t)}
function dropClient(c){const s=Net.conns.get(c);if(!s)return;Net.conns.delete(c);const e=G.pl.get(s.id);rmPl(s.id);if(e)sys(e.n+' left');if(G.phase!=='hunt')fill();sendMeta()}
function fromHost(m){if(!m||typeof m!=='object')return;
 if(m.t==='wel'){begin({host:false,online:true});G.my=num(m.id,0,1e9);Net.priv=!!m.priv;G.phase=str(m.ph,5);G.t=num(m.tm,0,999)}
 if(!G.on)return;
 if(m.t==='meta'&&Array.isArray(m.l)){const ids=new Set();for(const o of m.l.slice(0,16)){const id=num(o.id,0,1e9);ids.add(id);const e=G.pl.get(id)||addPl({id});const was=e.st;Object.assign(e,{n:str(o.n,14),c:num(o.c,0,7)|0,u:str(o.u,12),bot:!!o.bot,role:o.role==='m'?'m':'s',st:'ace'.includes(o.st)?o.st:'a',pid:str(o.pid,60)})}for(const id of [...G.pl.keys()])if(!ids.has(id))rmPl(id);onMeta()}
 if(m.t==='snap'&&Array.isArray(m.l)){G.phase=str(m.ph,5);G.t=num(m.tm,0,999);if(Array.isArray(m.br))G.br=[0,1,2,3].map(i=>num(m.br[i],0,1));for(const d of m.l.slice(0,16)){const e=G.pl.get(d[0]);if(!e||e.id===G.my)continue;e.p.set(num(d[1],0,84),num(d[2],0,6),num(d[3],0,84));e.yaw=num(d[4],-1e4,1e4);e.pitch=num(d[5],-2,2);e.ground=!!(d[6]&1);e.climbing=!!(d[6]&2)}}
 if(m.t==='ev'&&(m.k!=='spawn'||Array.isArray(m.p)&&m.p.every(Number.isFinite)))event(m);
 if(m.t==='chat')gotChat(m.id,clean(str(m.m,120)));if(m.t==='sys')feed('',str(m.m,60))}
function hostGone(){if(!G.on)return;leave();show('wait');$('waitT').textContent='Disconnected';$('err').textContent='The host left, so this ward closed.'}
const voicePeers=()=>[...G.pl.values()].filter(e=>!e.bot&&e.id!==G.my).map(e=>e.id===hostId()?hostPid():e.pid).filter(Boolean);
const hostId=()=>G.host?G.my:[...G.pl.values()].find(e=>!e.bot&&!e.pid)?.id,hostPid=()=>Net.up?.peer||'';
const onVoiceCall=pid=>voicePeers().includes(pid);

/* ---------- Starting and leaving ---------- */
function begin(o){for(const id of [...G.pl.keys()])rmPl(id);Object.assign(G,{on:true,code:'',phase:'wait',t:o.online?12:3,br:[0,0,0,0],...o});paused=false;scare=0;$('feed').textContent='';me.senseT=0;me.role='s';me.frozen=0;setExit(false);show('');$('hud').hidden=false;$('mic').hidden=true;pads()}
function hostGame(online,code=''){begin({host:true,online,code});G.next=1;const e=addPl({id:G.next++,n:cfg.name,c:cfg.suit,u:cfg.uid});G.my=e.id;const p=place(e,'S');event({k:'spawn',p,yaw:e.yaw,f:0});fill();for(const b of G.pl.values())if(b.bot)place(b,'S');sendMeta();say(online?'Waiting for others':'Wake up')}
function leave(){G.on=false;Net.stop();for(const id of [...G.pl.keys()])rmPl(id);G.host=G.online=false;scare=0;letGo();document.exitPointerLock?.();$('hud').hidden=$('chatbar').hidden=true;$('mic').className='';$('mic').textContent='Mic off';show('menu')}
const WHY={offline:'Could not reach the online service. Check your connection. Online play also does not work inside the Claude preview, only on the game’s own site.',none:'No server has that code. Check it and try again.',full:'That server is full.',lost:'Could not connect to that server. Try again, or switch between Wi-Fi and mobile data.',taken:'Try again.'};
async function go(kind,code){Snd.wake();const job=++Net.job;show('wait');$('waitT').textContent='Connecting';$('err').textContent=kind==='pub'?'Looking for an open ward':'';
 let r;try{if(kind==='pub'){Net.priv=false;r=await Net.joinPublic(helloMsg(),job)}else if(kind==='make'){Net.priv=true;const A='ABCDEFGHJKMNPQRSTUVWXYZ23456789';code=Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>A[x%A.length]).join('');await Net.host('p-'+code);r='host'}else{Net.priv=true;r=await Net.joinCode(code,helloMsg())}}catch(e){r=typeof e==='string'?e:'offline'}
 if(job!==Net.job){if(!G.on)Net.peer?.destroy();return}
 if(r==='host'){hostGame(true,code||'');if(code)feed('','Server code: '+code)}else if(r==='ok'||r==='joined'){G.code=code||''}
 else{Net.peer?.destroy();Net.peer=null;$('waitT').textContent='No way in';$('err').textContent=WHY[r]||WHY.offline;return}
 $('mic').hidden=!Net.voiceOk()}

/* ---------- Controls ---------- */
const inp={x:0,y:0,jump:0,climb:false,use:false},keys={};let stickId=null,lookId=null,sx=0,sy=0,lx=0,ly=0;
function stickHome(){const p=innerHeight>innerWidth;sx=96;sy=innerHeight-(p?130:104);drawStick()}
function drawStick(){const s=$('stick');s.style.left=sx+'px';s.style.top=sy+'px';s.firstChild.style.transform=`translate(${inp.x*44}px,${inp.y*44}px)`}
function setStick(x,y){let dx=(x-sx)/52,dy=(y-sy)/52;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}if(l<.14)dx=dy=0;inp.x=dx;inp.y=dy;drawStick()}
function turn(dx,dy){if(scare>0)return;me.yaw-=dx*cfg.sens*.0011;me.pitch=clamp(me.pitch-dy*cfg.sens*.0009,-1.35,1.35)}
function letGo(){stickId=lookId=null;inp.x=inp.y=0;inp.climb=inp.use=false;for(const k in keys)keys[k]=0;stickHome();document.querySelectorAll('.pad .down').forEach(b=>b.classList.remove('down'))}
const pad=$('touch');let touched=0;
pad.addEventListener('touchstart',e=>{e.preventDefault();touched=1;Snd.wake();if(document.activeElement!==document.body)document.activeElement.blur();for(const t of e.changedTouches){if(t.clientX<innerWidth*.45&&stickId===null){stickId=t.identifier;sx=clamp(t.clientX,70,innerWidth);sy=clamp(t.clientY,70,innerHeight-70);setStick(t.clientX,t.clientY)}else if(lookId===null){lookId=t.identifier;lx=t.clientX;ly=t.clientY}}},{passive:false});
pad.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches){if(t.identifier===stickId)setStick(t.clientX,t.clientY);if(t.identifier===lookId){turn((t.clientX-lx)*2.4,(t.clientY-ly)*2.4);lx=t.clientX;ly=t.clientY}}},{passive:false});
const up=e=>{for(const t of e.changedTouches){if(t.identifier===stickId){stickId=null;inp.x=inp.y=0;stickHome()}if(t.identifier===lookId)lookId=null}};
pad.addEventListener('touchend',up);pad.addEventListener('touchcancel',up);
let drag=false;pad.addEventListener('mousedown',e=>{if(touched||!G.on)return;Snd.wake();if(me.role==='m'&&(document.pointerLockElement||drag))doClaw();drag=true;try{pad.requestPointerLock?.()?.catch?.(()=>{})}catch{}});
addEventListener('mousemove',e=>{if(!touched&&G.on&&!paused&&(document.pointerLockElement===pad||drag&&e.buttons))turn(e.movementX,e.movementY)});addEventListener('mouseup',()=>drag=false);
function hold(id,down,upf){const b=$(id),d=e=>{e.preventDefault();e.stopPropagation();Snd.wake();b.classList.add('down');down()},u=e=>{e.preventDefault();b.classList.remove('down');upf?.()};
 b.addEventListener('touchstart',e=>{touched=1;d(e)},{passive:false});b.addEventListener('touchend',u);b.addEventListener('touchcancel',u);b.addEventListener('mousedown',d);b.addEventListener('mouseup',u);b.addEventListener('mouseleave',u)}
hold('jump',()=>inp.jump=.15);hold('climb',()=>inp.climb=true,()=>inp.climb=false);hold('use',()=>inp.use=true,()=>inp.use=false);
hold('claw',doClaw);hold('pounce',doPounce);hold('sense',doSense);
function free(){return G.on&&mine()?.st==='a'&&me.role==='m'&&me.frozen<=0}
function doClaw(){if(!free()||me.cd.claw>0)return;me.cd.claw=1;if(G.host)claw(mine());else Net.up?.send({t:'claw'})}
function doPounce(){if(!free()||me.cd.pounce>0||!me.ground)return;me.cd.pounce=4.5;me.v.set(-Math.sin(me.yaw)*13,clamp(5.4+me.pitch*3,4.5,8),-Math.cos(me.yaw)*13);me.air=.55;Snd.growl(.25)}
function doSense(){if(!free()||me.cd.sense>0)return;me.cd.sense=14;me.senseT=4;Snd.growl(.3)}
addEventListener('keydown',e=>{if(/INPUT/.test(e.target.tagName)||!G.on)return;const k=e.code;if(k==='Escape'){pause(!paused);return}if(paused||e.repeat)return;if(k==='Enter'||k==='KeyT'){e.preventDefault();openChat();return}
 if(k==='Space'||k.startsWith('Arrow'))e.preventDefault();keys[k]=1;if(k==='Space')me.role==='m'?doPounce():inp.jump=.15;if(k==='KeyF')doClaw();if(k==='KeyQ')doSense()});
addEventListener('keyup',e=>keys[e.code]=0);
for(const n of ['gesturestart','contextmenu','dblclick'])document.addEventListener(n,e=>e.preventDefault());
function pads(){$('padS').hidden=me.role==='m';$('padM').hidden=me.role!=='m';$('bar').hidden=me.role==='m'}

/* ---------- Screens ---------- */
const PAGES=['menu','solo','priv','you','how','set','pause','people','wait'];let backTo='menu';
function show(id){if(id==='set')backTo=G.on?'pause':'menu';if(id==='back')id=backTo;for(const p of PAGES)$(p).hidden=p!==id}
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{Snd.wake();show(b.dataset.go)}));
function pause(p){paused=p;letGo();if(p)document.exitPointerLock?.();show(p?'pause':'');$('codeline').textContent=G.code?'Server code: '+G.code:G.online?'You are online. The ward does not stop.':'';$('copy').hidden=!G.code;$('copy').textContent='Copy invite'}
$('menuB').onclick=()=>pause(true);$('resume').onclick=()=>pause(false);$('leave').onclick=leave;$('cancel').onclick=()=>{Net.job++;if(!G.on)Net.peer?.destroy();show('menu')};
$('goSolo').onclick=()=>{Snd.wake();hostGame(false)};$('online').onclick=()=>go('pub');$('make').onclick=()=>go('make');
$('joinB').onclick=()=>{const c=$('code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length===6)go('join',c);else $('code').focus()};
$('copy').onclick=async()=>{const u=location.origin+location.pathname+'?ward='+G.code;try{await navigator.clipboard.writeText(u);$('copy').textContent='Copied'}catch{$('copy').textContent=G.code}};
$('role').addEventListener('click',e=>{const v=e.target.dataset.v;if(v){cfg.role=v;store.set('role',v);roles()}});const roles=()=>[...$('role').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===cfg.role));roles();
$('name').value=cfg.name;$('name').oninput=e=>{cfg.name=clean(str(e.target.value,14)).trim()||'Subject';store.set('name',cfg.name)};
SUITS.forEach((c,i)=>{const b=document.createElement('button');b.style.backgroundColor=c;b.ariaLabel='Suit '+(i+1);b.onclick=()=>{cfg.suit=i;store.set('suit',i);[...$('suits').children].forEach((x,j)=>x.setAttribute('aria-pressed',i===j))};b.setAttribute('aria-pressed',i===cfg.suit);$('suits').append(b)});
for(const k of ['sens','bright','vol']){$(k).value=cfg[k];$(k).oninput=e=>{cfg[k]=+e.target.value;store.set(k,cfg[k]);apply()}}$('calm').checked=cfg.calm;$('calm').onchange=e=>{cfg.calm=e.target.checked;store.set('calm',cfg.calm);apply()};
function apply(){Snd.set(cfg.vol/10);calm=cfg.calm}apply();
function openChat(){letGo();document.exitPointerLock?.();$('chatbar').hidden=false;$('chatin').focus()}
$('chat').onclick=()=>$('chatbar').hidden?openChat():$('chatbar').hidden=true;
$('chatbar').onsubmit=e=>{e.preventDefault();const t=clean(str($('chatin').value,120)).trim();$('chatin').value='';$('chatin').blur();$('chatbar').hidden=true;if(!t)return;if(G.host)shout(mine(),t);else Net.up?.send({t:'chat',m:t})};
$('mic').onclick=async()=>{const b=$('mic');if(Net.mic){Net.micOff();b.className='';b.textContent='Mic off'}else try{b.textContent='...';await Net.micOn();b.className='on';b.textContent='Mic on'}catch{b.textContent='Mic off';feed('','The mic is blocked. Allow it in your browser settings.')}};
$('who').onclick=()=>{letGo();document.exitPointerLock?.();show('people');people()};$('peopleX').onclick=()=>show('');
function people(){const box=$('plist');box.textContent='';for(const e of G.pl.values()){const d=document.createElement('div');d.className='pl';const s=document.createElement('span');s.textContent=e.n;const m=document.createElement('small');m.textContent=e.id===G.my?'You':e.bot?'AI player':e.u in friends?'Friends':'Player';s.append(m);d.append(s);
 const btn=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{f();onMeta();people()};d.append(b)};
 if(!e.bot&&e.id!==G.my){btn(e.u in friends?'Unfriend':'Add friend',()=>{if(e.u in friends)delete friends[e.u];else friends[e.u]=e.n;store.set('friends',friends)});const pid=e.pid||hostPid();btn(Net.muted.has(pid)?'Unmute':'Mute',()=>{const on=!Net.muted.has(pid);Net.mute(pid,on);on?Net.muted.add(e.pid||'x'):Net.muted.delete(e.pid||'x')});if(G.host)btn('Kick',()=>{e.conn?.close();dropClient(e.conn)})}box.append(d)}}

/* ---------- Your own body ---------- */
function meTick(dt){const m=mine();if(!m)return;for(const k in me.cd)me.cd[k]-=dt;me.frozen-=dt;me.senseT-=dt;inp.jump-=dt;me.air=(me.air||0)-dt;
 const busy=paused||m.st!=='a'||me.frozen>0;let x=inp.x+(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),y=inp.y+(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}if(busy)x=y=0;
 const sp=me.role==='m'?MON_WALK:WALK,s=Math.sin(me.yaw),c=Math.cos(me.yaw);let wx=(x*c+y*s)*sp,wz=(-x*s+y*c)*sp;
 if(me.air>0){wx=me.v.x;wz=me.v.z}
 me.climb=!busy&&(inp.climb||keys.ShiftLeft||keys.ShiftRight||keys.KeyC);
 if(inp.jump>0&&!busy&&me.role==='s'){if(me.ground){me.v.y=JUMP;inp.jump=0}else if(me.wall&&me.stam>.12){me.v.set(me.wall.x*5,7,me.wall.z*5);me.stam-=.12;inp.jump=0;me.vault=null}}
 // breaker in reach
 let nb=-1;if(me.role==='s'&&m.st==='a')breakers.forEach((b,i)=>{if(G.br[i]<1&&b.p.distanceTo(me.p)<2.8)nb=i});me.nb=nb;me.using=nb>=0&&!busy&&(inp.use||keys.KeyE)?nb:-1;if(me.using>=0)wx=wz=0;
 move(me,wx,wz,dt);m.yaw=me.yaw;m.pitch=me.pitch;m.ground=me.ground;m.climbing=me.climbing;m.rp.copy(me.p);
 if(G.host){m.p.copy(me.p);m.using=me.using}
 else if((me.sendT=(me.sendT||0)-dt)<=0&&Net.up?.open){me.sendT=.06;const r=x=>Math.round(x*100)/100;Net.up.send({t:'s',d:[r(me.p.x),r(me.p.y),r(me.p.z),r(me.yaw),r(me.pitch),(me.ground?1:0)|(me.climbing?2:0),me.using]})}}

/* ---------- Drawing ---------- */
const scareHead=monsterHead();scareHead.visible=false;cam.add(scareHead);const scareLight=new T.PointLight(0xff5a40,0,4);scareLight.position.set(.4,-.5,.1);cam.add(scareLight);
const menuMon={...body(),rp:V(),yaw:Math.PI/2*-1,pitch:0,av:null};let menuStep=0,menuT=0,menuDark=0;
const eye=V();let heartT=0,growlT=3,stepPh=0,clankT=6,quality=1.5,slow=0,panic=0;
function drawMenu(dt){scareHead.visible=false;scareLight.intensity=0;$('hud').style.opacity=1;menuMon.av??=makeAvatar('m','#b7a896',false);menuMon.av.tag.visible=false;for(const o of [menuMon.av.root,...menuMon.av.arms.flatMap(a=>[a.up,a.fo,a.el,a.hand])])o.visible=true;
 menuT-=dt;if(menuT<=0){if(menuDark>0){menuDark=0;menuStep=(menuStep+1)%6;menuT=rnd(2.4,4.5)}else{menuDark=1;menuT=cfg.calm?.6:.22;Snd.ac&&Snd.clank()}}
 const x=[30,34,38,42,45.5,24][menuStep];menuMon.rp.set(x,RAD,40+(menuStep===4?.5:0));menuMon.p=menuMon.rp;menuMon.yaw=-Math.PI/2;if(menuDark)menuMon.av.last=null;pose(menuMon,dt,clock,eye);
 cam.position.set(49.2,1.55+Math.sin(clock*.8)*.03,40.2);cam.rotation.set(Math.sin(clock*.5)*.02,Math.PI/2+Math.sin(clock*.31)*.05,0,'YXZ');torch.intensity=menuDark?0:1.5;hemi.intensity=menuDark?.02:.16+cfg.bright*.05;$('red').style.opacity=.15;$('black').style.opacity=menuDark?.75:0;lights(clock,cam.position,0,menuDark>0)}
function hideMenuMon(){if(menuMon.av)for(const o of [menuMon.av.root,...menuMon.av.arms.flatMap(a=>[a.up,a.fo,a.el,a.hand])])o.visible=false}
function drawGame(dt){hideMenuMon();const m=mine();if(!m)return;const mon=me.role==='m',ghost=m.st==='e';
 eye.copy(me.p).add(V(0,mon?1.55:.75,0));if(ghost){const l=alive().filter(e=>e.id!==G.my),w=l[Math.floor(clock/12)%Math.max(1,l.length)];if(w)eye.copy(w.rp).add(V(0,w.role==='m'?1.9:1,0)),me.yaw+=Math.atan2(Math.sin(w.yaw-me.yaw),Math.cos(w.yaw-me.yaw))*dt*3}
 for(const e of G.pl.values()){if(!e.av)continue;const own=e.id===G.my;if(!own){if(e.rp.distanceTo(e.p)>5){e.rp.copy(e.p);e.av.last=null}else e.rp.lerp(e.p,G.host?1:Math.min(1,13*dt))}
  const vis=e.st!=='e'&&!(ghost&&e.rp.distanceTo(eye)<1.6),old=Math.floor(e.av.ph/Math.PI);pose(e,dt,clock,eye);e.av.root.visible=vis;for(const a of e.av.arms)for(const o of [a.up,a.fo,a.el,a.hand])o.visible=vis;
  e.av.mark.visible=!own&&e.role==='s'&&mon&&me.senseT>0;if(own)for(const o of e.av.root.children)o.visible=false;
  if(Math.floor(e.av.ph/Math.PI)!==old&&(e.ground||e.climbing)&&vis){const d=own?0:e.rp.distanceTo(me.p);Snd.step((e.role==='m'?.32:.16)*Math.max(0,1-d/20)*(own?.6:1),e.role==='m')}}
 const sp=Math.hypot(me.v.x,me.v.z),ph=m.av?.ph||0;cam.position.copy(eye);cam.position.y+=ghost?0:Math.abs(Math.sin(ph))*.07*Math.min(1,sp/4);cam.rotation.set(me.pitch,me.yaw,Math.sin(ph)*.018*Math.min(1,sp/4),'YXZ');
 // fear
 let d=99;if(!mon)for(const e of alive('m'))d=Math.min(d,e.rp.distanceTo(me.p));panic+=((d<16?1-d/16:0)-panic)*Math.min(1,3*dt);
 if(!mon&&G.phase==='hunt'&&m.st==='a'){heartT-=dt;if(heartT<=0&&d<18){Snd.heart(.12+panic*.5);heartT=1.15-panic*.72}growlT-=dt;if(growlT<=0){growlT=rnd(3,7);if(d<22)Snd.growl(.04+panic*.32)}}
 clankT-=dt;if(clankT<=0){clankT=rnd(7,19);Snd.clank()}
 const dead=G.phase==='hunt'&&HUNT-G.t<1.1;lights(clock,cam.position,panic,dead);
 torch.intensity=ghost?0:mon?.25:(1.7*(panic>.45&&!calm&&Math.sin(clock*31)+Math.sin(clock*17)>1.5?.25:1));torch.color.set(mon?0xff6a50:0xfff0d0);hemi.intensity=(mon?.22:.06)+cfg.bright*(mon?.07:.052);hemi.color.set(mon?0xd0806a:0xa9c7b4);
 $('red').style.opacity=mon?.4:Math.min(.75,panic*.8);$('black').style.opacity=me.frozen>0&&mon&&G.phase==='hunt'?Math.min(.88,me.frozen*.6):dead?.6:0;
 scareHead.visible=scare>0;$('hud').style.opacity=scare>0?0:1;scareLight.intensity=0;if(scare>0){scare-=dt;const k=clamp((1.7-scare)*5,0,1),j=calm?.006:.03;scareHead.position.set(rnd(-j,j),.1+rnd(-j,j),-1.7+k*.86);scareHead.rotation.set(.1,Math.PI,rnd(-j,j)*3);scareHead.jaw.rotation.x=-.3-k*.75;scareLight.intensity=2.2;$('red').style.opacity=.7;if(scare<.3)$('black').style.opacity=1-scare/.3}
 // world state
 breakers.forEach((b,i)=>{const v=G.br[i];b.bulb.material.color.set(v>=1?0x35ff6a:0xff1808);b.lever.rotation.x=-.8+v*1.6;b.lever.position.y=.2-v*.35});const open=G.phase!=='wait'&&G.br.every(x=>x>=1);if(open!==G.open){G.open=open;setExit(open)}hud(m,mon,ghost)}
let hudKey='';
function hud(m,mon,ghost){const s=Math.max(0,Math.ceil(G.t)),done=G.br.filter(x=>x>=1).length,left=[...G.pl.values()].filter(e=>e.role==='s'&&e.st==='a').length;
 const g=G.phase==='wait'?'Starts soon':G.phase==='end'?'Next round soon':ghost?'You escaped. Watching the others':mon?(me.frozen>0?'Let them run':`Hunt them. ${left} left`):done<4?`Breakers ${done} of 4`:'Get to the exit',k=s+g;
 if(k!==hudKey){hudKey=k;$('clock').textContent=(s/60|0)+':'+String(s%60).padStart(2,'0');$('goal').textContent=g}
 if(mon)for(const n of ['claw','pounce','sense'])$(n).classList.toggle('cool',me.cd[n]>0);else{$('use').classList.toggle('hot',me.nb>=0);$('bar').firstChild.style.width=me.stam*100+'%';$('bar').style.opacity=me.stam<.99?1:0}
 $('work').hidden=!(me.using>=0);if(me.using>=0)$('work').querySelector('i').style.width=G.br[me.using]*100+'%'}
let W=0,H=0,last=0,Q=0;
function size(){if(W===innerWidth&&H===innerHeight&&Q===quality)return;W=innerWidth;H=innerHeight;Q=quality;gl.setPixelRatio(Math.min(devicePixelRatio,quality));gl.setSize(W,H,false);cam.aspect=W/H;cam.fov=W<H?84:70;cam.updateProjectionMatrix();if(stickId===null)stickHome()}
function sim(dt){clock+=dt;if(!G.on)return;if(paused&&!G.online)return;if(G.host)hostTick(dt);meTick(dt);if(!G.host&&Net.up&&performance.now()-Net.seen>14000)hostGone()}
function frame(t){requestAnimationFrame(frame);const raw=(t-last)/1000||.016,dt=Math.min(.05,raw);last=t;size();
 // drop detail on slow phones
 slow+=((raw>.03?1:0)-slow)*.02;if(slow>.8&&!document.hidden){slow=.2;if(quality>.8)quality=quality>1.1?1:.75;else if(torch.castShadow)torch.castShadow=false}
 sim(dt);if(G.on)drawGame(dt);else drawMenu(dt);if(sayT>0&&(sayT-=dt)<=0)$('say').style.opacity=0;gl.render(scene,cam)}
document.addEventListener('visibilitychange',()=>{letGo();if(document.hidden&&G.on&&!G.online)pause(true)});
setInterval(()=>{if(document.hidden&&G.host&&G.online)for(let i=0;i<20;i++)sim(.05)},1000); // keeps the ward alive if the host switches apps for a moment
const invite=new URLSearchParams(location.search).get('ward');if(invite){$('code').value=invite.toUpperCase().slice(0,6);show('priv')}
window.hollow={G,me,sim,hostGame,leave,Net,move,event,scare:()=>scare=1.7};
requestAnimationFrame(frame);
