/* Makes a new building from a number. The same number always makes the same building, so everyone in a match gets the same one. */
const THEMES=[
 {name:'The Ward',wc:'#ffffff',fc:'#ffffff',cc:'#ffffff',fog:0x050807,d:.055,hemi:0xa9c7b4,lamp:0xcfeec8},
 {name:'The Drowned Level',wc:'#86b4c4',fc:'#6f98a6',cc:'#7fa0a8',fog:0x02090d,d:.07,hemi:0x86bcd6,lamp:0x9fdcf0,water:true},
 {name:'The Waiting Rooms',wc:'#ffffff',fc:'#c9a860',cc:'#e6d9a4',fog:0x120e04,d:.05,hemi:0xe2cd86,lamp:0xffe9a6,paper:true},
 {name:'The Cold Store',wc:'#d5e6f2',fc:'#b9cddb',cc:'#cfe0ea',fog:0x0c1318,d:.085,hemi:0xc3dcf0,lamp:0xe6f4ff},
 {name:'The Yard',wc:'#ffffff',fc:'#ffffff',cc:'#ffffff',fog:0x2a1d1a,d:.0085,hemi:0x8fa6c8,lamp:0xffe2a8,out:true}];
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
function genMap(seed){const R=rng(seed),N=21,g=Array.from({length:N},()=>Array(N).fill('#')),ri=n=>R()*n|0,ok=(c,r)=>g[r]?.[c]!==undefined&&'.PBESM'.includes(g[r][c]);
 const dist=(c0,r0)=>{const d=Array.from({length:N},()=>Array(N).fill(-1)),q=[[c0,r0]];d[r0][c0]=0;for(const [c,r] of q)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])if(ok(c+a,r+b)&&d[r+b][c+a]<0){d[r+b][c+a]=d[r][c]+1;q.push([c+a,r+b])}return d};
 // winding halls
 const st=[[1,1]];g[1][1]='.';while(st.length){const [c,r]=st[st.length-1],o=[[2,0],[-2,0],[0,2],[0,-2]].filter(([a,b])=>g[r+b]?.[c+a]==='#'&&c+a>0&&c+a<20&&r+b>0&&r+b<20);if(!o.length){st.pop();continue}const [a,b]=o[ri(o.length)];g[r+b/2][c+a/2]=g[r+b][c+a]='.';st.push([c+a,r+b])}
 // loops, so nobody gets stuck in a dead end
 for(let i=0,n=0;i<900&&n<44;i++){const c=1+ri(19),r=1+ri(19);if(g[r][c]!=='#'||(c+r)%2===0)continue;const h=ok(c-1,r)&&ok(c+1,r)&&!ok(c,r-1)&&!ok(c,r+1),v=ok(c,r-1)&&ok(c,r+1)&&!ok(c-1,r)&&!ok(c+1,r);if(h||v){g[r][c]='.';n++}}
 // rooms with things to climb
 const sets=[[[1,1,'T'],[3,3,'T'],[3,1,'c'],[1,3,'c']],[[1,2,'c'],[2,2,'P'],[3,2,'P'],[4,2,'C']],[[1,1,'D'],[3,1,'D'],[1,3,'c'],[3,3,'C']],[[1,1,'c'],[2,1,'P'],[3,1,'c'],[1,3,'T'],[3,3,'T']],[[2,1,'C'],[2,2,'P'],[2,3,'c']]];
 [[3,3],[11,3],[3,11],[11,11]].forEach(([X,Y],i)=>{const x=X+2*ri(2),y=Y+2*ri(2),w=5+2*ri(2);for(let r=y;r<y+5;r++)for(let c=x;c<Math.min(20,x+w);c++)g[r][c]='.';
  for(const [a,b,k] of sets[(ri(5)+i)%5]){const o=g[y+b][x+a];g[y+b][x+a]=k;if(!whole())g[y+b][x+a]=o}});
 function whole(){let n=0,f=null;for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(ok(c,r)){n++;f??=[c,r]}return dist(...f).flat().filter(x=>x>=0).length===n}
 const cells=(f)=>{const o=[];for(let r=1;r<20;r++)for(let c=1;c<20;c++)if(g[r][c]==='.'&&f(c,r))o.push([c,r]);return o},wall=(c,r)=>[[-1,0],[1,0],[0,-1],[0,1]].some(([a,b])=>g[r+b]?.[c+a]==='#');
 const d0=dist(1,1),near=cells(()=>true).sort((a,b)=>d0[a[1]][a[0]]-d0[b[1]][b[0]]);near.slice(0,5).forEach(([c,r])=>g[r][c]='S');const [mc,mr]=near[near.length-1];g[mr][mc]='M';
 // breakers spread as far apart as possible
 const picked=[[1,1]];for(let i=0;i<4;i++){const l=cells(wall).map(([c,r])=>[c,r,Math.min(...picked.map(p=>Math.abs(p[0]-c)+Math.abs(p[1]-r)))+R()]).sort((a,b)=>b[2]-a[2]);const [c,r]=l[0];g[r][c]='B';picked.push([c,r])}
 const ex=[];for(let r=1;r<20;r++)if(ok(19,r)&&g[r][19]!=='B')ex.push(r);g[ex.length?ex[ri(ex.length)]:1][20]='E';
 return g.map(r=>r.join(''))}
