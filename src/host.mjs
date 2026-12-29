import {adapt} from './adapter.mjs';

const get = s => document.querySelector(s);
const stage=get('main'), screen=get('canvas'), paint=screen.getContext('2d',{alpha:false});
const status=get('#status'), count=get('#count'), notice=get('#message'), picker=get('#open');
let deck=null, current=0, total=0, title=true, digits='', timer, notifying, opening=false;
let end=null, armed=false, received=0, portrait=false, label='';
const now=()=>performance.now();
function resize() {
    stage.style.setProperty('--fit',Math.min(innerWidth/1920,innerHeight/1080));
}
resize();
addEventListener('resize',resize);
function notify(text) {
    notice.textContent=text;
    notice.hidden=false;
    clearTimeout(notifying);
    notifying=setTimeout(()=>notice.hidden=true,4800);
}
function erase() {
    screen.hidden=true;
    if (screen.width!==1 || screen.height!==1) { screen.width=1; screen.height=1; }
}
function mask() {
    armed=false;
    erase();
}
function say(text) {
    if (label!==text) status.textContent=label=text;
}
function focusOK() {
    return document.fullscreenElement && !document.hidden && document.hasFocus();
}
function video(frame) {
    const w=frame.displayWidth,h=frame.displayHeight;
    const t=now();
    if ((received && t-received>2200) || !focusOK()) mask();
    received=t;
    portrait=w<h;
    if (!portrait) { mask(); say('请将手机转回竖屏'); return; }
    say('USB 已连接 · 全屏后按 V 显示');
    if (!armed || title) return;
    if (screen.width!==w || screen.height!==h) {screen.width=w; screen.height=h;}
    paint.drawImage(frame,0,0,w,h);
    screen.hidden=false;
}
// A local capability check only. Never open a picker or enumerate devices.
async function diagnostic() {
    const usb=location.protocol==='file:' && isSecureContext &&
        typeof navigator.usb?.requestDevice==='function';
    let avc=false;
    try {
        avc=!!(await VideoDecoder.isConfigSupported({codec:'avc1.42E01F', optimizeForLatency:true})).supported;
    } catch {}
    if (document.fullscreenElement) return;
    const resolution=Math.round(window.screen.width*devicePixelRatio)+' × '+Math.round(window.screen.height*devicePixelRatio);
    notify('屏幕约 '+resolution+'　·　WebUSB '+(usb?'可用':'不可用')+'　·　H.264 '+(avc?'可用':'不可用')+
        (usb&&avc?'　·　按 U 实测手机':'　·　仍可手动翻页'));
}
function disconnect() {
    mask();
    received=0;
    portrait=false;
    end=null;
    if (!/不可用|超时|请用|未选择/.test(label)) say('未连接');
}
function connect() {
    if (end || opening) return;
    mask();
    if (typeof globalThis.openMirror!=='function' || !navigator.usb || !globalThis.VideoDecoder || location.protocol!=='file:') {
        say('需要支持 WebUSB 和 H.264 的桌面 Chrome 或 Edge');
        return;
    }
    end=globalThis.openMirror(video,say,disconnect);
}
function shutdown() {
    mask();
    end?.();
    disconnect();
}
addEventListener('blur',mask);
addEventListener('pagehide',shutdown);
document.addEventListener('visibilitychange',mask);
document.addEventListener('fullscreenchange',()=>{mask();resize();notice.hidden=true;});
screen.addEventListener('contextlost',mask);
setInterval(()=>{
    if (received && now()-received>2200) {
        mask(); portrait=false; received=0; say('无新画面 · 恢复后须重新按 V');
    }
},200);

function resetDigits() { clearTimeout(timer); digits=''; }
function load(html) {
    if (opening) return;
    const prepared=adapt(html);
    opening=true;
    mask();
    resetDigits();
    const candidate=document.createElement('iframe');
    candidate.sandbox='allow-scripts';
    candidate.allow="usb 'none'; microphone 'none'; camera 'none'; display-capture 'none'; fullscreen 'none'; autoplay 'none'";
    candidate.setAttribute('aria-label','Slides');
    candidate.tabIndex=-1;
    candidate.style.visibility='hidden';
    const deadline=setTimeout(()=>{ removeEventListener('message',watch); candidate.remove(); opening=false; notify('放映稿未就绪，保留原稿件'); },8000);
    function watch(e) {
        if (e.source!==candidate.contentWindow || !candidate.isConnected || e.data?.kind!=='slide') return;
        const m=e.data;
        if (!Number.isInteger(m.page) || m.page<1 || !Number.isInteger(m.total) || m.page>m.total ||
            m.title!==(m.page===1) || !Number.isInteger(m.step)) return;
        if (candidate!==deck) {
            if (m.page!==1) return;
            clearTimeout(deadline);
            if (deck) {removeEventListener('message',deck.watcher);deck.remove();}
            candidate.watcher=watch;
            deck=candidate; deck.style.visibility='visible';
            opening=false;
        }
        current=m.page; total=m.total; title=m.title;
        candidate.style.clipPath=title ? 'none' : 'inset(0 0 0 484px)';
        if (title) erase();
        count.textContent=current+' / '+total+'  ·  '+m.step;
    }
    addEventListener('message',watch);
    candidate.srcdoc=prepared;
    stage.append(candidate);
}

function navigate(key,page) {
    if (page===1 || key==='Home') erase();
    deck?.contentWindow.postMessage({kind:'navigate',key,page},'*');
}
picker.onchange=async()=>{
    const file=picker.files?.[0];
    if (!file) return;
    try {load(await file.text());}
    catch { notify('稿件结构不兼容，已拒绝导入'); }
    finally { picker.value=''; }
};
addEventListener('keydown',e=>{
    const key=/^Key[BDFLORUVX]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    if (e.code==='KeyB' || key==='b' || e.key==='Escape') {
        mask(); resetDigits(); return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey || (e.isComposing && !e.code.startsWith('Key'))) return;
    if (e.key==='Tab') {e.preventDefault(); return;}
    if (e.repeat) {e.preventDefault();return;}
    if (/^[0-9]$/.test(key)) {
        digits=(digits+key).slice(-3);
        clearTimeout(timer); timer=setTimeout(resetDigits,3000);
        e.preventDefault(); return;
    }
    const jump=Number(digits), entered=!!digits;
    resetDigits();
    if (key==='enter' && entered) {
        e.preventDefault();
        if (jump>=1 && jump<=total) navigate(null,jump);
        return;
    }
    if (key==='f') {
        e.preventDefault(); mask();
        if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(()=>notify('请先把窗口移到观众屏，再按 F'));
        else document.exitFullscreen().catch(()=>{});
        return;
    }
    if (key==='x') {shutdown();return;}
    if (key==='v') {
        armed=!!(focusOK() && end && portrait && received && now()-received<2200);
        if (!armed) erase();
        return;
    }
    if (key==='d' && !document.fullscreenElement) {diagnostic();return;}
    if (key==='u' && !document.fullscreenElement) {connect();return;}
    if (key==='o' && !document.fullscreenElement && !opening) {mask();picker.click();return;}
    let action;
    if (['arrowright','arrowdown','pagedown',' ','enter'].includes(key)) action='ArrowRight';
    if (['arrowleft','arrowup','pageup','backspace'].includes(key)) action='ArrowLeft';
    if (['home','end','r','l'].includes(key)) action=key.length===1?key:e.key;
    if (e.shiftKey && ['arrowleft','arrowright'].includes(key)) {
        navigate(null,Math.max(1, Math.min(total,current+(key==='arrowleft'?-1:1))));
    } else if (action) navigate(action);
    e.preventDefault();
});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>e.preventDefault());
addEventListener('contextmenu',e=>e.preventDefault());

const preset=get('#preset').textContent;
try {
    if (preset) load(new TextDecoder().decode(Uint8Array.from(atob(preset),c=>c.charCodeAt(0))));
    else load(CALIBRATION);
} catch {
    notify('预载稿件不兼容，按 O 重新导入');
    load(CALIBRATION);
}
