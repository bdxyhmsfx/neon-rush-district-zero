import { browserPath, launch, waitFor } from './cdp.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const phase = process.argv[2] || 'after';
if(!['before','after','draft'].includes(phase))throw Error('Baseline is archived. Choose after or draft.');
const path=phase==='draft'?'test-results/wall-draft':'docs/screenshots/wallwatch-dusk/'+phase;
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
 const art=opts=>b.eval('__raceTest.artView('+JSON.stringify({map:'wallwatch',quality:'medium',...opts})+')');
 const stations=[null,-13,5,25,50,65,83,111,135,157,177,191,225,249,275,301,328,355,383,417,449,472,491,528,556,582,'duo'];
 for(const s of stations){
   const key=String(s??'menu');
   const opts=s==='duo'?{mode:'duo',s:25,second:355}:{s};
   log[key]=await art(opts);
   await save(key);
   if(phase!=='draft'&&[25,111,355,'duo'].includes(s)){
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
   for (const s of [10,37,75,103,132,162,188,227,261,295,335,369,397,440,480,515,543,580]){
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

