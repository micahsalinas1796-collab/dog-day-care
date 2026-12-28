/* Every sound is made in code. */
const Snd={ac:null,vol:.7,
 wake(){try{if(!this.ac){const a=this.ac=new (window.AudioContext||webkitAudioContext)();this.out=a.createGain();this.out.gain.value=this.vol;this.out.connect(a.destination);
   const n=this.noise=a.createBuffer(1,a.sampleRate*2,a.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
   for(const [f,v] of [[41,.13],[43.5,.13],[61.7,.05],[87,.025]]){const o=a.createOscillator(),g=a.createGain();o.type=f>60?'triangle':'sawtooth';o.frequency.value=f;g.gain.value=v;const l=a.createBiquadFilter();l.frequency.value=170;o.connect(l).connect(g).connect(this.out);o.start();const w=a.createOscillator(),wg=a.createGain();w.frequency.value=.05+f/900;wg.gain.value=v*.6;w.connect(wg).connect(g.gain);w.start()}
   const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=n;s.loop=true;f.type='bandpass';f.frequency.value=320;f.Q.value=2;g.gain.value=.035;s.connect(f).connect(g).connect(this.out);s.start()}
  if(this.ac.state!=='running')this.ac.resume()}catch{}},
 set(v){this.vol=v;if(this.out)this.out.gain.value=v},
 tone(type,a,b,d,v,delay=0,cut=4000){if(!this.ac||v<.004)return;const c=this.ac,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();f.frequency.value=cut;o.type=type;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+d);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.03,d/4));g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(f).connect(g).connect(this.out);o.start(t);o.stop(t+d)},
 hiss(freq,d,v,q=1,delay=0,to=freq){if(!this.ac||v<.004)return;const c=this.ac,t=c.currentTime+delay,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(f).connect(g).connect(this.out);s.start(t,Math.random());s.stop(t+d)},
 step(v,mon){this.hiss(mon?170:420,.12,v,1.5);this.tone('sine',mon?75:110,45,.1,v*1.3)},
 heart(v){this.tone('sine',62,38,.16,v);this.tone('sine',55,34,.18,v*.75,.22)},
 growl(v){this.tone('sawtooth',62+Math.random()*30,34,1.1,v,0,420);this.tone('square',47,30,1.2,v*.5,.05,300);this.hiss(500,1,v*.6,4,0,180)},
 scream(){for(let i=0;i<6;i++)this.tone('sawtooth',500+i*173,1400-i*140,1.1,.16,i*.012,5200);this.hiss(1800,1.1,.6,.7,0,700);this.tone('sine',90,28,1.2,.7)},
 swipe(v=.3){this.hiss(900,.2,v,1,0,3000)},
 clank(){const f=180+Math.random()*300,v=.05+Math.random()*.06;for(const k of [1,1.51,2.37,3.1])this.tone('triangle',f*k,f*k*.97,1.4/k,v/k);this.hiss(700,.2,v,2)},
 power(){this.tone('square',50,110,.8,.16,0,700);this.tone('sine',220,440,.5,.15,.1)},
 exit(){for(let i=0;i<3;i++)this.tone('sawtooth',310,290,.6,.13,i*.75,1200)}};
