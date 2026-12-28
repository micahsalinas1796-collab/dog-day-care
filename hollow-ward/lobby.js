/* The lobby. No rounds: you start here, walk down the tunnel into the building, and come back here when you are caught or get out. */
const TC=10,LOBBY_Z=78,inLobby=p=>!!G.free&&p.z>LOBBY_Z;
/* joins the lobby and its tunnel on to the bottom of any map */
function withLobby(m){const g=m.slice(0,21).map(r=>[...r]);for(let r=20;r>0;r--){if(r<20&&'.PBSM'.includes(g[r][TC]))break;g[r][TC]='t'}for(let r=21;r<30;r++)g.push(Array.from({length:21},(_,c)=>r<24?(c===TC?'t':'#'):r<29&&c>=TC-3&&c<=TC+3?'o':'#'));return g.map(r=>r.join(''))}
const lobbyThings=[];
function buildLobby(b){lobbyThings.length=0;const cx=TC*CELL,z0=24*CELL-2,z1=28*CELL+2,xl=(TC-3)*CELL-2,xr=(TC+3)*CELL+2;
 // the tunnel: low, narrow and dark
 MAP.forEach((row,r)=>[...row].forEach((k,c)=>{if(k!=='t')return;const x=c*CELL,z=r*CELL;solid(x,z,CELL,CELL,2.3,WALL_H,true);b.add(M.wall,G3.box,x,4.15,z,CELL,3.7,CELL);if(r>=20){for(const s of [-1,1]){solid(x+s*1.6,z,.8,CELL,0,2.3,true);b.add(M.metal,G3.box,x+s*1.6,1.15,z,.8,2.3,CELL)}b.add(M.dark,G3.box,x,2.24,z,2.4,.12,.3).add(M.dark,G3.cyl,x+1.05,1.9,z,.07,CELL,.07,Math.PI/2,0,0).add(glow('#ff5a2a'),G3.ball,x-1.12,1.75,z,.05,.05,.05)}}));
 const sign=(x,y,z,yaw,w,h,draw)=>{const t=canvasTex(512,Math.round(512*h/w),draw),m=std({map:t,roughness:.75,emissive:0xffffff,emissiveMap:t,emissiveIntensity:.5});m.userData.tmp=1;const o=new T.Mesh(plane,m);o.scale.set(w,h,1);o.position.set(x,y,z);o.rotation.y=yaw;world.add(o)};
 sign(cx,3.2,z0+.05,0,4.6,1.3,(g,w,h)=>{g.fillStyle='#120d08';g.fillRect(0,0,w,h);g.textAlign='center';g.fillStyle='#d3281f';g.font='bold 58px "Rubik Wet Paint",Impact,sans-serif';g.fillText(theme.name.toUpperCase(),w/2,66,490);g.fillStyle='#e9dfc4';g.font='30px "Special Elite",monospace';g.fillText('this way in',w/2,116)});
 for(const s of [-1,1])b.add(M.wood,G3.box,cx+s*1.35,1.2,z0+.08,.22,2.4,.2);b.add(M.wood,G3.box,cx,2.42,z0+.08,2.95,.24,.22);
 // four buttons that change where the tunnel goes
 THEMES.slice(0,4).forEach((t,i)=>{const z=z0+3.4+i*3.6,p=V(xl+.12,1.4,z);b.add(M.metal,G3.box,xl+.06,1.4,z,.12,.8,.8);const o=new T.Mesh(G3.cyl,glow(i===mapTheme?'#ffd34a':'#5d6a72'));o.rotation.z=Math.PI/2;o.scale.set(.2,.12,.2);o.position.copy(p).setX(xl+.17);world.add(o);sign(xl+.05,2.3,z,Math.PI/2,2.6,.62,(g,w,h)=>{g.fillStyle=i===mapTheme?'#3a2c0c':'#12160f';g.fillRect(0,0,w,h);g.fillStyle=i===mapTheme?'#ffd34a':'#e9dfc4';g.textAlign='center';g.font='bold 46px "Special Elite",monospace';g.fillText(t.name,w/2,h/2+16,490)});if(i!==mapTheme)lobbyThings.push({p,t:'GO HERE',do:()=>ask({t:'place',v:i})})});
 // the monster's head on a stand
 {const p=V(xr-1.3,1.4,z0+4);b.add(M.dark,G3.box,p.x,.55,p.z,.7,1.1,.7).add(M.metal,G3.box,p.x,1.12,p.z,.85,.08,.85);const h=headOf(G.kind||0);h.position.set(p.x,1.62,p.z);h.rotation.y=Math.PI/2;world.add(h);solid(p.x,p.z,.7,.7,0,1.15);sign(xr-.05,2.75,p.z,-Math.PI/2,2.5,.6,(g,w,h)=>{g.fillStyle='#1a0808';g.fillRect(0,0,w,h);g.fillStyle='#ff5a45';g.textAlign='center';g.font='bold 44px "Special Elite",monospace';g.fillText('Be the monster',w/2,h/2+15,490)});lobbyThings.push({p,t:'BE IT',do:()=>ask({t:'swap'})})}
 // somewhere to sit, climb and swing while you wait
 for(const x of [cx-6,cx+6]){b.add(M.wood,G3.box,x,.5,z1-1,4,.12,.9);for(const i of [-1,1])b.add(M.dark,G3.box,x+i*1.6,.24,z1-1,.12,.48,.8);solid(x,z1-1,4,.9,0,.56)}
 crate(b,xr-1.6,0,z1-4.4,2.4,1.3,true);solid(xr-1.6,z1-4.4,2.4,2.4,0,1.3);crate(b,xr-1.4,0,z1-1.6,2.6,2.6,false);solid(xr-1.4,z1-1.6,2.6,2.6,0,2.6);
 for(const z of [z0+9,z0+13.5]){swings.push({x:cx,z,alongZ:false,y:3.9});b.add(std({color:lin('#d08a3a'),roughness:.4}),G3.cyl,cx,3.9,z,.07,3.6,.07,0,0,Math.PI/2);for(const s of [-1.6,1.6])b.add(M.dark,G3.cyl,cx+s,4.95,z,.035,2.1,.035)}
 tv(b,cx-9,3.2,z1-.4,Math.PI);sign(cx+3,2.2,z1-.05,Math.PI,3,1.5,(g,w,h)=>{g.fillStyle='#cdbd92';g.fillRect(0,0,w,h);g.fillStyle='#231a0d';g.font='bold 34px "Special Elite",monospace';['Go down the tunnel.','Do the job. Find the exit.','If it gets you,','you wake up here.'].forEach((s,i)=>g.fillText(s,28,62+i*50,460))})}
function lobbyNear(){if(!inLobby(me.p)||me.role!=='s')return null;return lobbyThings.find(o=>Math.hypot(o.p.x-me.p.x,o.p.z-me.p.z)<1.9)||null}
function ask(m){if(G.host)lobbyAsk(mine(),m);else Net.up?.send(m)}

/* ---------- Host: keeps the building going for as long as anyone is here ---------- */
const prey=()=>alive('s').filter(e=>!inLobby(e.p)),realIn=()=>prey().some(e=>!e.bot);
function farCell(){const l=[];MAP.forEach((row,r)=>r<20&&[...row].forEach((k,c)=>k==='.'&&l.push([c,r])));const near=prey().filter(e=>!e.bot).map(e=>cellOf(e.p));near.push([TC,19]);return l.map(p=>[p,Math.min(12,...near.map(q=>Math.abs(q[0]-p[0])+Math.abs(q[1]-p[1])))+Math.random()*4]).sort((a,b)=>b[1]-a[1])[0][0]}
function putAt(e,c,r,yaw,f=0){const p=[c*CELL+rnd(-.5,.5),RAD,r*CELL+rnd(-.5,.5)];e.p.set(...p);e.rp.copy(e.p);e.v.set(0,0,0);e.yaw=yaw;e.warp=1;e.ai=null;e.using=-1;e.fuse=null;e.hid=false;e.frozen=f;e.st='a';tell(e,{t:'ev',k:'spawn',p,yaw,f})}
function goHome(e){if(e.bot)putAt(e,...farCell(),0);else putAt(e,TC-2+Math.random()*4|0,27,0)}
function newJob(first){const opts=[0,1,2,3,4].filter(j=>j!==G.job||first),mod=Math.random()<.35?['moon','fog','turbo','dead'][Math.random()*4|0]:'none';G.doneT=null;return{job:opts[Math.random()*opts.length|0],mod}}
function startFree(){G.phase='hunt';G.t=100;G.itemT=2;G.wxW=rnd(30,45);G.darkT=rnd(50,90);G.glue=[];G.doneT=null;keepT=0;keepFree();if(!G.online&&cfg.role==='m')lobbyAsk(mine(),{t:'swap'})}
let keepT=0;
function keepFree(){const bots=[...G.pl.values()].filter(e=>e.bot),mb=bots.filter(e=>e.role==='m'),sb=bots.filter(e=>e.role==='s'),mans=[...G.pl.values()].filter(e=>!e.bot&&e.role==='m').length,real=[...G.pl.values()].filter(e=>!e.bot).length,wantM=mans?0:1,wantS=clamp(3-real,0,2);let ch=false;
 const make=role=>{const used=[...G.pl.values()].map(e=>e.n),n=BOT_NAMES.filter(x=>!used.includes(x)),e=addPl({id:G.next++,n:n[Math.random()*n.length|0],c:Math.random()*SUITS.length|0,h:Math.random()*MASKS.length|0,u:'',bot:true,role});putAt(e,...farCell(),0,role==='m'?3:0);ch=true};
 while(mb.length>wantM){rmPl(mb.pop().id);ch=true}while(mb.length<wantM){make('m');mb.push(1)}while(sb.length>wantS){rmPl(sb.pop().id);ch=true}while(sb.length<wantS){make('s');sb.push(1)}if(ch)sendMeta()}
function freeTick(dt){if((keepT-=dt)<=0){keepT=1;keepFree()}
 for(const e of G.pl.values())if(inLobby(e.p)){e.perk=null;e.used=e.shield=false}
 if(G.br.every(x=>x>=1)){G.doneT=(G.doneT??50)-dt;if(G.doneT<=0||G.doneT<44&&!realIn()){const n=newJob();for(const e of G.pl.values())e.fuse=null;toAll({t:'ev',k:'job',...n})}}}
/* things people ask for in the lobby */
function lobbyAsk(e,m){if(!e||e.st!=='a')return;
 if(m.t==='swap'){if(e.role==='m'){e.role='s';sendMeta();goHome(e)}else if([...G.pl.values()].some(o=>!o.bot&&o.role==='m'))tell(e,{t:'ev',k:'note',m:'Someone is already the monster'});else{e.role='m';sendMeta();putAt(e,...farCell(),0,2)}keepFree();return}
 if(m.t==='place'){if(alive().some(o=>!o.bot&&o!==e&&!inLobby(o.p))){tell(e,{t:'ev',k:'note',m:'Someone is still inside'});return}const th=num(m.v,0,3)|0;toAll({t:'ev',k:'map',s:th===0&&Math.random()<.3?0:1+(Math.random()*9e8|0),th,kd:!G.online&&cfg.beast>=0?cfg.beast:Math.random()*3|0,free:1,...newJob(true)});for(const o of G.pl.values())if(o.bot)putAt(o,...farCell(),0,o.role==='m'?3:0);sendMeta()}}

/* ---------- Every device ---------- */
let wasLobby=true;
function lobbyEvent(m){if(m.k==='job'){G.job=num(m.job,0,4)|0;G.mod=m.mod in MODS?m.mod:'none';G.map.job=G.job;G.map.mod=G.mod;me.fuse=false;setupJob();if(!inLobby(me.p))say('New job. '+JOBS[G.job].n+(G.mod!=='none'?'. '+MODS[G.mod]:''),4)}if(m.k==='note')say(str(m.m,60),2);if(m.k==='map'&&m.free&&G.on)say(THEMES[mapTheme].name,2)}
/* walking in or out of the building */
function lobbyTick(){const now=inLobby(me.p);if(now===wasLobby)return;wasLobby=now;if(now){me.perk=null;me.gripK=1;perkT=0;$('perks').hidden=true;me.item=null;if(G.host){const e=mine();if(e)e.item=null}hideGhost();return}
 if(me.role==='s'){gained=0;ghostT=rnd(12,24);offerPerks();say(JOBS[G.job].n+(G.mod!=='none'?'. '+MODS[G.mod]:''),4)}}
