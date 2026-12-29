import {adapt,extractSlides} from './adapter.mjs';
import {staleMs} from './link.mjs';
import {createStatus} from './monitor.mjs';

const get = s => document.querySelector(s);
const stage=get('main'), screen=get('canvas'), paint=screen.getContext('2d',{alpha:false});
const count=get('#count'), notice=get('#message'), picker=get('#open');
let deck=null, current=0, total=0, title=true, digits='', timer, notifying, opening=false;
let timedOut=false, session=null, armed=false, received=null, portrait=false, size='', phase='idle', since=0, failures=0;
const display=createStatus(notify);
function render() {
    const t=now();
    display.render({phase, elapsed:t-since, age:received===null?Infinity:t-received, failures,
        timedOut, size, portrait, armed, visible:!screen.hidden, title, page:current, total,
        focused:document.hasFocus(), fullscreen:!!document.fullscreenElement});
}
function transition(next) {
    phase=next;
    since=now();
    render();
}
const now=()=>performance.now();
function resize() {
    const height=Math.max(1,innerHeight-get('#setup').offsetHeight);
    stage.style.setProperty('--mid',height/2+'px');
    stage.style.setProperty('--fit',Math.min(innerWidth/1920,height/1080));
}
resize();
addEventListener('resize',resize);
new ResizeObserver(resize).observe(get('#setup'));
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
function focusOK() {
    return document.fullscreenElement && !document.hidden && document.hasFocus();
}
function video(frame) {
    const w=frame.displayWidth,h=frame.displayHeight;
    const t=now();
    const stale=received!==null && t-received>=staleMs;
    const changed=phase!=='live' || portrait!==(w<h) || stale;
    if (stale || !focusOK()) mask();
    received=t;
    size=w+' × '+h;
    portrait=w<h;
    if (!portrait) mask();
    if (armed && !title) {
        if (screen.width!==w || screen.height!==h) {screen.width=w; screen.height=h;}
        paint.drawImage(frame,0,0,w,h);
        screen.hidden=false;
    }
    if (phase!=='live') {failures=0;transition('live');}
    else if (changed) render();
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
function disconnect(reason,expired=false) {
    mask();
    timedOut=expired;
    session=null;
    received=null;
    size='';
    portrait=false;
    if (['frameError','startError','ended','decode'].includes(reason)) failures++;
    else if (reason!=='stopped') failures=0;
    transition(reason);
}
function connect() {
    if (session || opening) return;
    mask();
    if (typeof globalThis.openMirror!=='function' || !navigator.usb || !globalThis.VideoDecoder || location.protocol!=='file:') {
        disconnect('unsupported'); return;
    }
    timedOut=false;
    const operation={};
    session=operation;
    try {
        operation.cancel=globalThis.openMirror(
            frame=>{if (session===operation) video(frame);},
            next=>{
                if (session!==operation || next==='live') return;
                if (next==='closing') { mask(); received=null; }
                transition(next);
            },
            (reason,expired)=>{if (session===operation) disconnect(reason,expired);}
        );
    } catch {if (session===operation) disconnect('openError');}
}
function shutdown() {
    mask();
    session?.cancel?.();
    if (session || phase!=='stopped') disconnect('stopped');
}
function refreshPrivacy() {mask();render();}
addEventListener('blur',refreshPrivacy);
addEventListener('focus',render);
addEventListener('pagehide',()=>{shutdown();display.close();});
document.addEventListener('visibilitychange',refreshPrivacy);
document.addEventListener('fullscreenchange',()=>{refreshPrivacy();resize();notice.hidden=true;});
screen.addEventListener('contextlost',()=>{shutdown();transition('context');});
setInterval(()=>{
    if (received!==null && now()-received>=staleMs) mask();
    render();
},200);
render();

function resetDigits() { clearTimeout(timer); digits=''; }
function load(html) {
    if (opening) return;
    const prepared=adapt(extractSlides(html));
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
        render();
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
get('#setup').addEventListener('click',e=>{
    const button=e.target.closest('button[data-key]');
    if (button && !document.fullscreenElement) {
        button.blur();
        dispatchEvent(new KeyboardEvent('keydown',{key:button.dataset.key,cancelable:true}));
    }
});
addEventListener('keydown',e=>{
    const key=/^Key[BDFLORSUVX]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    if (e.code==='KeyB' || key==='b' || e.key==='Escape') {
        refreshPrivacy(); resetDigits(); return;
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
        armed=!!(focusOK() && session && portrait && received!==null && now()-received<staleMs);
        if (!armed) erase();
        render();
        return;
    }
    if (key==='s' && !document.fullscreenElement) {display.toggle(); render();return;}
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
