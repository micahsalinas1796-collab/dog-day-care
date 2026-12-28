/* Arm mode: no joystick. Each thumb is one hand. Pull down to drag yourself along, pull both hard and let go to leap. */
const arms=[null,null];let armSpeed=0,armLast=-999,armStep=store.get('armstep',0),armMoved=0,armTurned=0,armClimbed=0;
const armUI=[$('armL'),$('armR')];
function armStart(t){const s=t.clientX<innerWidth/2?0:1,i=arms[s]?1-s:s;if(arms[i])return;arms[i]={id:t.identifier,x:t.clientX,y:t.clientY,y0:t.clientY,dy:0,v:0,t:performance.now(),pull:0};armUI[i].style.left=t.clientX+'px';armUI[i].style.top=t.clientY+'px';armUI[i].hidden=false}
function armDrag(t){const i=arms.findIndex(a=>a&&a.id===t.identifier);if(i<0)return;const a=arms[i],n=performance.now(),dy=t.clientY-a.y,dx=t.clientX-a.x,dt=Math.max(4,n-a.t);turn(dx*2.4,0);armTurned+=Math.abs(dx);a.dy+=dy;a.v+=(dy/dt*1000-a.v)*.6;a.x=t.clientX;a.y=t.clientY;a.t=n;armUI[i].style.left=t.clientX+'px';armUI[i].style.top=t.clientY+'px'}
function armEnd(t){const i=arms.findIndex(a=>a&&a.id===t.identifier);if(i<0)return;const a=arms[i],n=performance.now();arms[i]=null;armUI[i].hidden=true;if(me.plant)me.plant[i]=null;
 if(a.v>420&&n-a.t<170){const o=arms[1-i];if(o&&o.v>420&&n-o.t<170)armLast=n;else if(n-armLast<260){me.role==='m'?doPounce():inp.jump=.2;armLast=-999}}}
function armReset(){arms[0]=arms[1]=null;armSpeed=0;me.arm=false;me.plant=null;for(const u of armUI)u.hidden=true}
function armPlant(i){const f=V(-Math.sin(me.yaw),0,-Math.cos(me.yaw)),s=i?1:-1,o=me.p.clone().addScaledVector(V(-f.z,0,f.x),s*.34);return me.wall&&(!me.ground||me.climb)?o.add(V(-me.wall.x*.5,.95,-me.wall.z*.5)):o.addScaledVector(f,1.15).add(V(0,.2,0))}
/* called before the body moves; returns where the hands are pulling you */
function armMove(dt,busy,wx,wz){let pull=0,held=0,walk=0;arms.forEach(a=>{if(!a)return;held++;a.pull+=(a.dy/Math.max(dt,.004)-a.pull)*Math.min(1,20*dt);a.dy=0;if(a.pull>pull)pull=a.pull;a.y0=clamp(a.y0,a.y-85,a.y+60);const o=a.y-a.y0,w=o>12?Math.min(1,(o-12)/48):o<-28?-.5:0;if(Math.abs(w)>Math.abs(walk))walk=w});if(busy){me.arm=false;armSpeed=0;me.plant=null;return[wx,wz]}
 const mon=me.role==='m',top=(mon?MON_RUN*KINDS[G.kind].sp:RUN*1.06)*(1+me.flow*.02)*speedMul()*glueMul(me)*(me.perk==='sprint'?1.09:me.perk==='haste'?1.07:1)*(me.fuse?.88:1),want=Math.min(top,pull*.021),fx=-Math.sin(me.yaw),fz=-Math.cos(me.yaw);
 const facing=me.wall&&-(me.wall.x*fx+me.wall.z*fz)>.4;me.arm=held>0;me.armPull=clamp(Math.max(pull*.0115,walk*2.8),0,7.5);
 if(held&&!mon)me.climb=me.ground?!!facing&&(pull>90||walk>.8)&&!(me.run>.3&&me.wall.top<1.8):true;
 // hands push you up to speed; letting go coasts, and holding still brakes
 if(want>armSpeed)armSpeed+=(want-armSpeed)*Math.min(1,14*dt);else armSpeed*=Math.exp(-(held&&!walk?3.5:.6)*dt);const pace=walk*(mon?MON_WALK:WALK)*.92;if(walk>0&&armSpeed<pace)armSpeed+=(pace-armSpeed)*Math.min(1,9*dt);if(walk<0&&armSpeed<1){const k=walk*4;me.run=0;me.plant=null;armLesson(dt);return[fx*k,fz*k]}if(armSpeed<.15)armSpeed=0;if(me.wall&&facing&&!me.ground)armSpeed=Math.min(armSpeed,3);me.run=clamp(armSpeed/top,0,1);
 me.plant??=[null,null];arms.forEach((a,i)=>{if(!a){me.plant[i]=null;return}const p=me.plant[i];if(!p||p.distanceTo(me.p)>1.75||((p.x-me.p.x)*fx+(p.z-me.p.z)*fz)<(me.climbing?-.15:.5)){me.plant[i]=armPlant(i);if(me.ground||me.wall){Snd.step(.12,mon);if(!p)try{navigator.vibrate?.(8)}catch{}}}armUI[i].classList.toggle('grip',me.ground||!!me.wall||!!me.swing)});
 const kx=wx||wz;armLesson(dt);return kx?[wx,wz]:[fx*armSpeed,fz*armSpeed]}
/* one move at a time, only in the Yard, only until you have done it */
const LESSONS=['Pull a thumb down and hold it there to walk. Pull again with the other thumb to go faster','Slide a thumb sideways to turn','Pull both thumbs down fast and let go to leap','Face the big red tower and pull down to climb. Your hand sticks while your thumb is down'];
function armLesson(dt){const box=$('lesson');if(!G.yard||armStep>=LESSONS.length||me.role!=='s'){box.hidden=true;return}box.hidden=false;box.textContent=(armStep+1)+' of 4. '+LESSONS[armStep];const f=Math.hypot(me.v.x,me.v.z);
 if(armStep===0&&(armMoved+=f*dt)>14||armStep===1&&armTurned>160||armStep===2&&me.v.y>6||armStep===3&&me.climbing&&(armClimbed+=Math.max(0,me.v.y)*dt)>2.5){armStep++;armTurned=0;store.set('armstep',armStep);Snd.power();say(armStep<4?'Nice':'You got it',1.2);if(armStep>=4)box.hidden=true}}
function armApply(){document.body.classList.toggle('arms',cfg.arms);if(!cfg.arms){armReset();$('lesson').hidden=true}}
$('arms').checked=cfg.arms;$('arms').onchange=e=>{letGo();cfg.arms=e.target.checked;store.set('arms',cfg.arms);if(cfg.arms){armStep=0;armMoved=armTurned=armClimbed=0;store.set('armstep',0)}armApply()};armApply();
