import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdir,writeFile } from 'node:fs/promises';
import { browserPath,launch,waitFor } from './cdp.js';

const chrome=browserPath('chrome')??browserPath('edge');
test('offline item boxes, pickups and player keys on the three upgraded maps',
  {skip:!chrome,timeout:90000},async()=>{
    const b=await launch(chrome,1600,900,{software:false});
    async function capture(key){
      if(!process.env.ITEM_CAPTURE)return;
      const path='docs/screenshots/item-integration';
      await mkdir(path,{recursive:true});
      const {data}=await b.call('Page.captureScreenshot',{format:'webp',quality:91,fromSurface:true});
      await writeFile(path+'/'+key+'.webp',Buffer.from(data,'base64'));
    }
    const inspect=()=>b.eval('__raceTest.inspect()');
    const advance=n=>b.eval('__raceTest.advance('+n+');__raceTest.inspect()');
    const press=async (key,code,vk)=>{
      await b.key(key,code,true,vk);
      await b.key(key,code,false,vk);
      return advance(1);
    };
    try{
      await b.call('Network.enable');
      await b.call('Network.setBlockedURLs',{urls:['http://*','https://*']});
      await b.open(resolve('dist-test/play.html'));
      await waitFor(()=>b.eval('window.__raceTest?.inspect().rendered>0'));
      await b.eval('__raceTest.fixedRandom(0)');
      for(const map of ['wallwatch','neon','pingfeng']){
        const view=async options=>{
          await b.eval('__raceTest.artView('+JSON.stringify({map,...options})+')');
          await b.eval('__raceTest.fixedRandom(0)');
        };
        await view({s:0});
        if(map==='pingfeng')await b.eval('__raceTest.campusLandscape()');
        const boxes=(await inspect()).boxes;
        assert.equal(boxes.length,15);
        const s=boxes[0].s;
        await view({s:s-12,rollingSpeed:20});
        await capture(map);
        for(const mode of ['solo','duo']){
          await view({s:s-4,second:s-4,mode,rollingSpeed:18});
          const n=mode==='duo'?2:1;
          const state=await advance(15);
          assert.equal(state.views,n);
          assert.ok(state.karts.slice(0,n).every(k=>k.item));
          const picked=state.boxes.filter(v=>v.cooldown>0);
          assert.ok(picked.length>=n&&picked.every(v=>!v.visible));
          const pickups=await b.eval(`Array.from(document.querySelectorAll('.hud-side:not([hidden]) .pickup-toast')).map(el=>{
            const name=el.querySelector('.pickup-toast-name');
            const rect=el.getBoundingClientRect();
            return { visible:!el.hidden&&el.classList.contains('is-visible'), label:el.querySelector('.pickup-toast-label').textContent,
              name:name.textContent, color:getComputedStyle(name).color, pointer:getComputedStyle(el).pointerEvents,
              source:el.dataset.source, rect:[rect.left,rect.right,rect.top,rect.bottom] };
          })`);
          assert.equal(pickups.length,n);
          for(const [i,p] of pickups.entries()){
            assert.equal(p.visible,true);
            assert.equal(p.label,'获得道具');
            assert.ok(p.name.length>0);
            assert.match(p.color,/rgba\(.*, 0\.\d+\)/,'pickup text should stay translucent');
            assert.equal(p.pointer,'none');
            assert.equal(p.source,'box');
            const span=n===2?800:1600;
            assert.ok(p.rect[0]>=i*span-1&&p.rect[1]<=(i+1)*span+1,'each pickup toast stays inside its own view');
          }
          const slots=await b.eval('Array.from(document.querySelectorAll(".hud-side:not([hidden]) .item-slot.has-item .item-key"),e=>e.textContent)');
          assert.deepEqual(slots,['E','小键盘 2 / O'].slice(0,n));
          if(mode==='duo')await capture(map+'-duo');
          const one=await press('e','KeyE',69);
          assert.equal(one.karts[0].item,null);
          assert.equal(one.karts[0].stats.items,1);
          if(mode==='duo'){
            assert.equal(one.karts[1].item,state.karts[1].item);
            await b.eval('__raceTest.useItem(1)');
            const two=await inspect();
            assert.equal(two.karts[1].stats.items,1);
          }
          const later=await advance(286);
          assert.ok(later.boxes.slice(0,5).every(v=>v.visible&&v.cooldown===0));
          assert.equal(await b.eval('Array.from(document.querySelectorAll(".pickup-toast")).every(e=>e.hidden)'),true,
            'pickup toast should fade out by itself');
        }
      }
      assert.deepEqual(b.errors,[]);
    }finally{await b.close()}
  });



