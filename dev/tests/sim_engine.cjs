// Monte-Carlo check of the adaptive engine: does the measured level track true ability?
const fs = require('fs'); global.QS = {};
eval(fs.readFileSync(__dirname + '/../../srcjs/js/20-engine.js', 'utf8'));
const E = QS.engine;
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const B = {Easy:-1.25, Moderate:0, Advanced:1.25};
function mkPool(nE,nM,nA){const p=[];let k=0;[['Easy',nE],['Moderate',nM],['Advanced',nA]].forEach(([d,n])=>{for(let i=0;i<n;i++)p.push({id:'i'+(k++),difficulty:d,topic:'t'+(i%5),a:1.5,b:B[d],c:0.25});});return p;}
// A pool that uses the nine-point difficulty_rating (tier +/- 0.4 logits), e.g. the CDISC distribution of v2.2.
const RB = {'E-':-1.65,'E':-1.25,'E+':-0.85,'M-':-0.4,'M':0,'M+':0.4,'A-':0.85,'A':1.25,'A+':1.65};
const TIER = {E:'Easy', M:'Moderate', A:'Advanced'};
function mkRated(counts){const p=[];let k=0;Object.entries(counts).forEach(([r,n])=>{for(let i=0;i<n;i++)p.push({id:'r'+(k++),difficulty:TIER[r[0]],topic:'t'+(k%5),a:1.5,b:RB[r],c:0.25});});return p;}
function run(trueTheta, pool, n, rng){
  const ans=[];
  for(let i=0;i<n;i++){const it=E.selectNext(pool,ans,rng); if(!it)break;
    const s = rng() < E.prob(trueTheta,it) ? 1 : 0;
    ans.push({itemId:it.id,topic:it.topic,a:it.a,b:it.b,c:it.c,score:s,difficulty:it.difficulty});}
  return E.eap(ans);
}
const rng = mulberry32(42);
for (const [name,pool] of [['R (21/46/21)',mkPool(21,46,21)],['Async (5/15/11)',mkPool(5,15,11)],
    ['Rated 9-point (CDISC-like, 52 items)',mkRated({'E-':2,'E':8,'E+':3,'M-':3,'M':18,'M+':6,'A-':5,'A':6,'A+':1})]]) {
  console.log('\n== pool', name);
  for (const n of [5,8,12]) {
    let rows=[]; let hit=0, within1=0, N=0, abs10=0;
    for (const t of [-2,-1.5,-0.6,0.1,0.9,1.8,2.5]) {
      let est=[],lv=[];
      for(let r=0;r<400;r++){const e=run(t,pool,n,rng); est.push(e.theta); lv.push(E.level(e.theta).n);
        const tl=E.level(t).n; N++; if(E.level(e.theta).n===tl)hit++; if(Math.abs(E.level(e.theta).n-tl)<=1)within1++;
        abs10+=Math.abs(E.score10(e.theta)-E.score10(t));}
      const m=est.reduce((a,b)=>a+b)/est.length;
      const dist=[1,2,3,4,5].map(k=>Math.round(100*lv.filter(x=>x===k).length/lv.length));
      rows.push(`  θ=${t.toFixed(1).padStart(4)} true L${E.level(t).n}  est ${m.toFixed(2).padStart(5)}  level% ${dist.join('/')}`);
    }
    console.log(` n=${n}: exact ${(100*hit/N).toFixed(0)}%  ±1 ${(100*within1/N).toFixed(0)}%  mean |error| on the 0-10 scale ${(abs10/N).toFixed(2)}`); console.log(rows.join('\n'));
  }
}
// deterministic personas
const pool=mkPool(21,46,21);
function persona(fn,n){const ans=[];for(let i=0;i<n;i++){const it=E.selectNext(pool,ans,rng);ans.push({itemId:it.id,topic:it.topic,a:it.a,b:it.b,c:it.c,score:fn(it),difficulty:it.difficulty});}const e=E.eap(ans);return `${e.theta.toFixed(2)}±${e.se.toFixed(2)} ${E.score10(e.theta).toFixed(1)}/10 ${E.band(E.score10(e.theta)).name} path=${ans.map(a=>a.difficulty[0]+a.score).join(' ')}`;}
console.log('\nPersonas (n=8 / n=5 / n=12):');
for (const [nm,fn] of [['perfect',()=>1],['all wrong',()=>0],['easy only',it=>it.difficulty==='Easy'?1:0],['easy+moderate',it=>it.difficulty==='Advanced'?0:1]])
  console.log(' ', nm.padEnd(14), '|', [8,5,12].map(n=>persona(fn,n).split(' path')[0]).join(' | '));
console.log(' path perfect n=8:', persona(()=>1,8).split('path=')[1]);
console.log(' path E+M n=8:', persona(it=>it.difficulty==='Advanced'?0:1,8).split('path=')[1]);
