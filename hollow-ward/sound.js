/* Every sound is made in code. */
const Snd={ac:null,vol:.7,
 wake(){try{if(!this.ac){const a=this.ac=new (window.AudioContext||webkitAudioContext)();this.out=a.createGain();this.out.gain.value=this.vol;const lim=a.createDynamicsCompressor();lim.threshold.value=-9;lim.ratio.value=16;lim.attack.value=.002;this.out.connect(lim).connect(a.destination);const ir=a.createBuffer(2,a.sampleRate*2.4,a.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3.2)}const rv=a.createConvolver(),rg=a.createGain();rv.buffer=ir;rg.gain.value=.4;this.dry=a.createGain();this.dry.connect(this.out);this.dry.connect(rv).connect(rg).connect(this.out);this.amb=a.createGain();this.amb.connect(this.out);
   const n=this.noise=a.createBuffer(1,a.sampleRate*2,a.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
   for(const [f,v] of [[41,.13],[43.5,.13],[61.7,.05],[87,.025]]){const o=a.createOscillator(),g=a.createGain();o.type=f>60?'triangle':'sawtooth';o.frequency.value=f;g.gain.value=v;const l=a.createBiquadFilter();l.frequency.value=170;o.connect(l).connect(g).connect(this.amb);o.start();const w=a.createOscillator(),wg=a.createGain();w.frequency.value=.05+f/900;wg.gain.value=v*.6;w.connect(wg).connect(g.gain);w.start()}
   const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=n;s.loop=true;f.type='bandpass';f.frequency.value=320;f.Q.value=2;g.gain.value=.035;s.connect(f).connect(g).connect(this.amb);s.start()}
  if(this.ac.state!=='running')this.ac.resume()}catch{}},
 set(v){this.vol=v;if(this.out)this.out.gain.value=v},
 tone(type,a,b,d,v,delay=0,cut=4000){if(!this.ac||v<.004)return;const c=this.ac,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();f.frequency.value=cut;o.type=type;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+d);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.03,d/4));g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(f).connect(g).connect(this.dry);o.start(t);o.stop(t+d)},
 hiss(freq,d,v,q=1,delay=0,to=freq){if(!this.ac||v<.004)return;const c=this.ac,t=c.currentTime+delay,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(f).connect(g).connect(this.dry);s.start(t,Math.random());s.stop(t+d)},
 step(v,mon){this.hiss(mon?170:420,.12,v,1.5);this.tone('sine',mon?75:110,45,.1,v*1.3)},
 heart(v){this.tone('sine',62,38,.16,v);this.tone('sine',55,34,.18,v*.75,.22)},
 growl(v){this.tone('sawtooth',62+Math.random()*30,34,1.1,v,0,420);this.tone('square',47,30,1.2,v*.5,.05,300);this.hiss(500,1,v*.6,4,0,180)},
 at(t,f){setTimeout(()=>G.on&&f(),t*1000)},
 duck(v,s){if(this.amb)this.amb.gain.setTargetAtTime(v,this.ac.currentTime,s/3)},
 /* the breath in before the scream */
 hush(){this.hiss(700,.5,.09,1.2,0,2600)},
 scream(k=1,kind=0){const p=[1,.7,1.45][kind]||1;for(let i=0;i<9;i++)this.tone(i%2?'sawtooth':'square',(430+i*151)*p,(1650-i*120)*p,1.25+i*.04,.17*k,i*.008,6500);for(let i=0;i<7;i++)this.tone('sawtooth',(900+i*37)*p,(700+i*90)*p,.16,.2*k,.1+i*.13,5000);this.hiss(2100*p,1.4,.85*k,.6,0,500);this.hiss(260,.9,.7*k,.8,0,90);this.tone('sine',110,24,1.5,1*k);this.tone('square',55,30,.5,.45*k,0,300)},
 sting(k){for(const f of [233,247,311,370,392])this.tone('sawtooth',f*2,f*2.06,.9,.09*k,0,3600);this.hiss(1500,.5,.3*k,1,0,400);this.tone('sine',80,35,.7,.5*k)},
 thud(k){this.tone('sine',95,32,.28,.6*k);this.hiss(180,.14,.5*k,1)},
 whisper(){let t=0;for(let i=0;i<9;i++){const d=.08+Math.random()*.16;this.hiss(1400+Math.random()*2400,d,.09,5,t,1200+Math.random()*2600);this.hiss(500+Math.random()*500,d,.05,6,t);t+=d+.03+Math.random()*.09}},
 siren(){this.tone('sawtooth',320,640,.85,.075,0,1500);this.tone('sawtooth',640,320,.85,.075,.85,1500)},
 down(){this.tone('sawtooth',190,28,1.8,.22,0,800);this.hiss(400,.3,.3,2);this.clank()},
 swipe(v=.3){this.hiss(900,.2,v,1,0,3000)},
 clank(){const f=180+Math.random()*300,v=.05+Math.random()*.06;for(const k of [1,1.51,2.37,3.1])this.tone('triangle',f*k,f*k*.97,1.4/k,v/k);this.hiss(700,.2,v,2)},
 power(){this.tone('square',50,110,.8,.16,0,700);this.tone('sine',220,440,.5,.15,.1)},
 exit(){for(let i=0;i<3;i++)this.tone('sawtooth',310,290,.6,.13,i*.75,1200)}};
