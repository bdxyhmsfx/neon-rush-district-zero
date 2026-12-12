import { browserPath, launch, waitFor } from './cdp.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const phase = process.argv[2] || 'after';
if(!['after','draft'].includes(phase))throw Error('Baseline is archived. Choose after or draft.');
const path=phase==='draft'?'test-results/neon-draft':'docs/screenshots/neon-night/'+phase;
await mkdir(path,{recursive:true});
const b=await launch(browserPath('chrome'),1920,1080,{software:false});
const log={};
const save=async key=>{
 const {data}=await b.call('Page.captureScreenshot',{format:'webp',quality:94,fromSurface:true});
 await writeFile(path+'/'+key+'.webp',Buffer.from(data,'base64'));
};
try{
 await b.call('Network.enable');
 await b.call('Network.setBlockedURLs',{urls:['http://*','https://*']});
 await b.open(resolve('dist-test/play.html'));
 await waitFor(()=>b.eval('window.__raceTest?.inspect().rendered>0'),30000);
 const art=opts=>b.eval('__raceTest.artView('+JSON.stringify({map:'neon',quality:'medium',...opts})+')');
 const stations=[null,-13,5,33,65,93,133,154,191,226,275,320,357,401,457,492,532,586,662,712,771,801,'duo'];
 for(const s of stations){
   const key=String(s??'menu');
   const opts=s==='duo'?{mode:'duo',s:65,second:223}:{s};
   log[key]=await art(opts);
   await save(key);
   if(phase!=='draft'&&[65,191,586,'duo'].includes(s)){
     const p=log[key].perf=await b.eval('__raceTest.artBenchmark(75)');
     console.log(s, (75000/p.frameTimes.reduce((a,b)=>a+b)).toFixed(1),p.calls,p.triangles,p.renderer);
   }
 }
 if(phase==='after'){
   for(const quality of ['low','high']){
     log[quality]=await art({s:65,quality});await save(quality);
   }
   await art({});
   await b.eval('document.querySelector("#home [data-action=start]").click();__raceTest.advance(205,true)');
   log.drive=[];
   for (const s of [10,44,79,112,144,189,243,285,335,390,431,497,562,636,702,778,819]){
     const frame=await b.eval(`(()=>{
      for(let i=0;i<260;i++){
       const a=__raceTest.inspect().karts[0].s;
       if(a>=${s}&&a<${s+4})break;
       __raceTest.advance(3,true,false);
      }
      __raceTest.advance(1,true);
      return __raceTest.inspect();
     })()`);
     if(Math.abs(frame.karts[0].s-s)>5)throw Error(JSON.stringify(frame.karts[0]));
     log.drive.push(frame);await save('drive-'+s);
   }
   await b.eval('__raceTest.advance(95,true)');
   log.lap=await b.eval('__raceTest.inspect().karts[0].laps');
   console.log('driven laps',log.lap);
 }
 if(b.errors.length)throw Error(JSON.stringify(b.errors));
 await writeFile(path+'/views.json',JSON.stringify(log,null,2));
}finally{await b.close()}

