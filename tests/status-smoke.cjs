// Exercise failure paths of the release artifact, below the WebUSB boundary.
// Only phase deadlines are compressed in the timeout tests.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const puppeteer=require('puppeteer-core');
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n));
(async()=>{
    const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',
        headless:!process.env.HEADED,args:['--disable-background-networking']});
    const p=await browser.newPage();
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message.slice(0,100)));
    p.on('request',req=>{if(!/^(file|about|data):/.test(req.url()))errors.push(req.resourceType());});
    const press=k=>p.keyboard.press(k);
    const state=()=>p.evaluate(()=>[document.querySelector('#bar').dataset.phase,document.querySelector('#status').innerText,
        document.querySelector('.action').textContent,document.querySelector('canvas').hidden]);
    const phase=expected=>p.waitForFunction(name=>document.querySelector('#bar').dataset.phase===name,{timeout:5600},expected);
    const trial=async(mode,expected)=>{
        await p.evaluate(mode=>{testUSB.mode=mode;},mode);
        await press('u');
        await phase(expected);
        assert((await state())[3]);
    };
    try {
        await p.evaluateOnNewDocument(require('./virtual-usb.cjs'),require('./frames.cjs'));
        await p.evaluateOnNewDocument(()=>{
            const timeout=window.setTimeout.bind(window);
            window.setTimeout=(fn,ms,...args)=>timeout(fn,window.fastTimes && [10000,12000,15000,45000].includes(ms)?700:ms,...args);
        });
        await p.goto(pathToFileURL(path.resolve(__dirname,'../projector.html')).href);
        await p.waitForFunction(()=>document.querySelector('#count').textContent.startsWith('1 / '));
        await trial('cancel','cancel');
        await trial('blocked','denied');
        await trial('busy','busy');
        await trial('authHold','auth');
        assert.match((await state())[2],/解锁/);
        const stamp=await p.$eval('.eta',e=>e.textContent);
        await press('u');
        await p.waitForFunction(start=>document.querySelector('.eta').textContent!==start,{timeout:3500},stamp);
        assert.notEqual(stamp,await p.$eval('.eta',e=>e.textContent));
        assert.equal(await p.evaluate(()=>testUSB.selected),4);
        await press('ArrowRight'); await p.waitForFunction(()=>document.querySelector('#count').textContent.startsWith('2 / '));
        await press('x');await phase('stopped');
        await p.evaluate(()=>window.fastTimes=true);
        for (const name of ['open','auth','push','start','frame']) {
            await trial(name+'Hold',name+'Error');
            assert.match((await state())[1],/超时/);
        }
        assert.match((await state())[2],/重新打开/);
        console.log('cancel, permission, interface busy, duplicate U, X, five timeout paths OK');
        await p.evaluate(()=>window.fastTimes=false);
        await trial('authHold','auth');
        await p.evaluate(()=>testUSB.unplug());await phase('unplug');
        await sleep(250);await phase('unplug');
        assert.match((await state())[2],/插好/);
        const popup=new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('missing monitor')),5000);
            p.once('popup',q=>{clearTimeout(timer);resolve(q);});
        });
        await press('s');const panel=await popup;
        await p.bringToFront();
        // An occluded popup can have requestAnimationFrame suspended. Poll its
        // actual DOM from the test process, independent of the monitor's focus.
        const reports=async (text,ms=5000)=>{
            const limit=Date.now()+ms;
            let actual;
            do {
                actual=await panel.evaluate(()=>document.body.innerText);
                if (actual.includes(text)) return;
                await sleep(120);
            } while (Date.now()<limit);
            assert.fail('Monitor expected '+text+', saw '+actual);
        };
        await reports('USB 连接已断开');
        await trial('ok','live');
        await reports('画面就绪');
        assert.equal(await panel.$('canvas,iframe,video,img'),null);
        await press('f');
        await p.waitForFunction(()=>!!document.fullscreenElement && getComputedStyle(document.querySelector('#setup')).display==='none');
        await sleep(280);await press('v');await reports('正在投屏');
        await p.evaluate(()=>testUSB.stalled=true);
        await phase('stale');await reports('画面暂停');
        assert((await state())[3]);
        await reports('按 X 停止投屏',11500);
        await p.evaluate(()=>testUSB.stalled=false);
        await phase('live');await reports('已遮挡');assert((await state())[3]);
        await press('v');await reports('正在投屏');
        await p.evaluate(()=>testUSB.unplug());await reports('USB 连接已断开');
        assert((await state())[3]);
        await press('Home');await reports('第 1 / 3 页');
        await panel.close();
        await p.bringToFront();
        await press('ArrowRight');
        await p.waitForFunction(()=>document.querySelector('#count').textContent.startsWith('2 / '));
        assert.deepEqual(errors,[]);
        console.log('private monitor, frame stall, manual rearm, unplug, independent paging OK');
    } catch(e) {console.error(await state(),errors);throw e;}
    finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
