/* Online play. Phones connect straight to whoever hosts the ward; a free matchmaking service only introduces them. */
const PREFIX='hollow-ward-v2-',PUBLIC_WARDS=8,MAX_PLAYERS=8;
const VOICE_IN_PUBLIC=false; // voice only works in private servers, so strangers can't talk to anyone
const Net={peer:null,conns:new Map(),up:null,mic:null,calls:new Map(),heard:new Map(),muted:new Set(),priv:false,job:0,
 opts(){const b=new URLSearchParams(location.search).get('broker');return b?{host:b.split(':')[0],port:+b.split(':')[1],path:'/',secure:false}:{}},
 async lib(){if(window.Peer)return;await new Promise((ok,no)=>{const s=document.createElement('script');s.src='lib/peerjs.min.js';s.onload=ok;s.onerror=no;document.head.append(s)})},
 open(id){return new Promise(async(ok,no)=>{try{await this.lib()}catch{return no('offline')}if(!window.RTCPeerConnection)return no('offline');
  const p=id?new Peer(id,this.opts()):new Peer(this.opts()),to=setTimeout(()=>{p.destroy();no('offline')},12000);
  p.on('open',()=>{clearTimeout(to);ok(p)});p.on('error',e=>{if(!p.open){clearTimeout(to);p.destroy();no(e.type==='unavailable-id'?'taken':'offline')}});p.on('disconnected',()=>{if(!p.destroyed)setTimeout(()=>{try{!p.destroyed&&p.disconnected&&p.reconnect()}catch{}},1500)});
  p.on('call',c=>{const ok=this.voiceOk()&&onVoiceCall(c.peer);if(!ok){c.close();return}c.answer();c.on('stream',s=>this.play(c.peer,s));c.on('close',()=>this.unplay(c.peer))})})},
 voiceOk(){return this.priv||VOICE_IN_PUBLIC},
 /* returns 'ok', 'full' or 'none' */
 try(peer,id,hello){return new Promise(ok=>{const c=peer.connect(id,{reliable:true});let done=false;const end=r=>{if(done)return;done=true;clearTimeout(to);peer.off('error',bad);if(r!=='ok')c.close();ok(r)},bad=e=>end(e.type==='peer-unavailable'?'none':'lost'),to=setTimeout(()=>end('lost'),9000);
  peer.on('error',bad);c.on('open',()=>c.send(hello));c.on('data',m=>{if(!done){if(m?.t==='wel'){this.up=c;this.seen=performance.now();end('ok');fromHost(m)}else if(m?.t==='full')end('full')}else if(this.up===c){this.seen=performance.now();fromHost(m)}});c.on('close',()=>{if(!done)end('lost');else if(this.up===c)hostGone()})})},
 async host(id){const p=await this.open(PREFIX+id);this.peer=p;p.on('connection',c=>{c.on('data',m=>{try{fromClient(c,m)}catch(e){console.warn(e)}});c.on('close',()=>dropClient(c))});return p},
 async joinCode(code,hello){this.peer=await this.open();return this.try(this.peer,PREFIX+'p-'+code,hello)},
 /* look for a public ward with space; if there is none, become one */
 async joinPublic(hello,job){let p=await this.open();const order=[...Array(PUBLIC_WARDS).keys()];
  for(let k=0;k<order.length;k++){if(job!==this.job){p.destroy();return 'stop'}const id='pub-'+order[k];let r=await this.try(p,PREFIX+id,hello);
   if(r==='ok'){this.peer=p;return 'joined'}
   if(r==='none'){try{await this.host(id);p.destroy();return 'host'}catch(e){if(e!=='taken')throw e;await new Promise(o=>setTimeout(o,900));r=await this.try(p,PREFIX+id,hello);if(r==='ok'){this.peer=p;return 'joined'}}}}
  p.destroy();return 'full'},
 all(m,but){for(const c of this.conns.keys())if(c!==but&&c.open)c.send(m)},
 stop(){this.job++;this.micOff();for(const k of [...this.heard.keys()])this.unplay(k);const p=this.peer;this.peer=this.up=null;this.conns.clear();this.muted.clear();p?.destroy()},
 /* ---- voice ---- */
 async micOn(){this.mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});this.callAll()},
 micOff(){this.mic?.getTracks().forEach(t=>t.stop());this.mic=null;for(const c of this.calls.values())c.close();this.calls.clear()},
 callAll(){if(!this.mic||!this.peer||!this.voiceOk())return;const ids=voicePeers();for(const id of ids)if(!this.calls.has(id)){const c=this.peer.call(id,this.mic);if(c)this.calls.set(id,c)}for(const [id,c] of this.calls)if(!ids.includes(id)){c.close();this.calls.delete(id)}},
 play(id,s){this.unplay(id);const a=new Audio();a.autoplay=true;a.setAttribute('playsinline','');a.srcObject=s;a.muted=this.muted.has(id);a.play().catch(()=>{});this.heard.set(id,a)},
 unplay(id){const a=this.heard.get(id);if(a){a.pause();a.srcObject=null;this.heard.delete(id)}},
 mute(id,on){on?this.muted.add(id):this.muted.delete(id);const a=this.heard.get(id);if(a)a.muted=on}};
