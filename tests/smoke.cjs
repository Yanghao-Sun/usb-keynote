const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Single synthetic solid teal frames (FFmpeg color=0x23cc90, libx264,
// yuv420p, SEI removed). No USB hardware or video file needed on the test host.
function color(sps,idr) {
    return {sps:[...Buffer.from(sps,'base64')],idr:[...Buffer.from(idr,'base64')]};
}
const tall=color('AAAAAWdkAAyssgSFNgIgAAADACAAAAZR4oVJAAAAAWjrw8siwA==','AAABZYiEBL/+6Mn8yx6lP87os25tOOYR6OmHV6jlHyI/EpT1s2L5enqFGYiidYABBAHOVnT4vyOAABxR');
const wide=color('AAAAAWdkAAyssgKCdgIgAAADACAAAAZR4oVJAAAAAWjrw8siwA==','AAABZYiEBL/+6Mn8yx6lP87os25tOOYR6OmHV6jlHyG0Yi8oiGAAMBFFCR4bZEReqdgcgAABEwf8cWymZiE=');
(async()=>{
    const chrome=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',
        headless:!process.env.HEADED,args:['--disable-background-networking']});
    const page=await chrome.newPage();
    let errors=[],network=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,100));});
    page.on('request',r=>{if(!/^(file|about|data):/.test(r.url())) network.push(r.resourceType());});
    const key=k=>page.keyboard.press(k);
    const wait=fn=>page.waitForFunction(fn,{timeout:6000});
    const visible=()=>wait(()=>!document.querySelector('canvas').hidden);
    const hidden=()=>wait(()=>document.querySelector('canvas').hidden && document.querySelector('canvas').width===1);
    const read=()=>page.evaluate(()=>[document.querySelector('#count').textContent,document.querySelector('#status').textContent]);
    const at=n=>page.waitForFunction(num=>document.querySelector('#count').textContent.startsWith(num+' / '),{timeout:6000},n);
    const jump=async n=>{for (const digit of String(n)) await key(digit); await key('Enter');await at(n);};
    const armed=async()=>{await key('v');await visible();};
    const ready=async()=>{await key('u');await wait(()=>document.querySelector('#status').textContent.startsWith('USB '));};
    try {
        await page.evaluateOnNewDocument(require('./virtual-usb.cjs'),{tall,wide});
        await page.setViewport({width:1920,height:1080});
        await page.goto(pathToFileURL(path.resolve(__dirname,'../projector.html')).href);
        await at(1);
        await key('d');
        await wait(()=>document.querySelector('#message').textContent.includes('H.264 可用'));
        assert.equal(await page.evaluate(()=>testUSB.selected),0);
        if (process.argv[2]) {
            const picker=await page.$('#open');
            await picker.uploadFile(path.resolve(process.argv[2]));
            await wait(()=>!document.querySelector('#count').textContent.includes(' / 3  '));
        }
        const total=Number((await read())[0].split('/')[1].split('·')[0]);
        await key('ArrowRight');await at(2);
        await key('Home');await at(1);
        await jump(total);await key('Home');await at(1);
        assert.equal(await page.evaluate(()=>testUSB.selected),0);
        console.log('independent navigation',total,'pages');
        await ready();
        await hidden();
        await key('f');await wait(()=>!!document.fullscreenElement);
        await sleep(300);await key('v');await sleep(200);await hidden();
        await key('ArrowRight');await at(2);await visible();
        assert.deepEqual(await page.evaluate(()=>{const c=document.querySelector('canvas');return [c.width,c.height];}),[144,320]);
        await key('b');await hidden();await key('b');await sleep(300);await hidden();
        await armed();
        await key('Home');await at(1);await hidden();
        await jump(2);await visible();
        await page.evaluate(()=>testUSB.landscape=true);await hidden();
        await page.evaluate(()=>testUSB.landscape=false);await sleep(350);await hidden();
        await armed();
        await page.evaluate(()=>testUSB.stalled=true);await hidden();
        await page.evaluate(()=>testUSB.stalled=false);await sleep(350);await hidden();
        await armed();
        await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await hidden();
        await armed();
        await page.evaluate(()=>testUSB.unplug());await hidden();
        await key('End');await at(total);
        await key('f');await wait(()=>!document.fullscreenElement);
        await ready();await key('f');await wait(()=>!!document.fullscreenElement);
        await sleep(350);await hidden();await armed();await key('x');await hidden();
        await key('Home');await at(1);
        const services=await page.evaluate(()=>testUSB.services);
        assert.equal(services.length,6);
        assert.equal(await page.evaluate(()=>testUSB.auth),2);
        for (let i=0;i<6;i+=3) {
            assert.equal(services[i],'sync:');
            assert.match(services[i+1],/com.genymobile.scrcpy.Server 3\.3\.3/);
            for (const flag of ['control=false','audio=false','clipboard_autosync=false','power_on=false','send_device_meta=false'])
                assert(services[i+1].includes(flag));
            assert.match(services[i+2],/^localabstract:scrcpy_[a-f0-9]{8}$/);
        }
        console.log('video path, privacy, rotation, stall, disconnect and recovery OK');
        for (const [width,height] of [[1920,1080],[1280,800],[2560,1080],[3840,2160]]) {
            await page.setViewport({width,height});await sleep(120);
            const rect=await page.evaluate(()=>document.querySelector('aside').getBoundingClientRect().toJSON());
            const z=Math.min(width/1920,height/1080);
            for(const [value,expected] of [[rect.x,(width-1920*z)/2],[rect.y,(height-1080*z)/2],[rect.width,484*z],[rect.height,1080*z]])
                assert(Math.abs(value-expected)<0.5);
        }
        assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
        console.log('4 aspect/scale checks, zero network requests, zero browser errors');
    } catch(e) {
        console.log(await read(),await page.evaluate(()=>[testUSB.selected,testUSB.packets,testUSB.services.length]),errors);
        throw e;
    } finally {await chrome.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
