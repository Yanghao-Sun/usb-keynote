import {describe,staleMs} from './link.mjs';

const text=(parent,selector,value)=>{
    const field=parent.querySelector(selector);
    if (field.textContent!==value) field.textContent=value;
};

export function createStatus(notify) {
    const bar=document.querySelector('#bar');
    const button=document.querySelector('#primary');
    let panel, content;
    function close() {
        if (panel && !panel.closed) panel.close();
        panel=null; content=null;
    }
    function toggle() {
        if (panel && !panel.closed) {close();return;}
        panel=window.open('','_blank','popup,width=480,height=354');
        if (!panel) {notify('小窗被浏览器拦截。窗口底部仍会显示连接状态。');return;}
        const doc=panel.document;
        doc.title='投屏状态';
        doc.documentElement.lang='zh-CN';
        doc.head.append(document.querySelector('style').cloneNode(true));
        content=doc.body;
        content.className='monitor info';
        content.append(document.querySelector('#monitor').content.cloneNode(true));
        panel.opener=null;
        window.focus();
    }
    function render(s) {
        const view=describe(s);
        const live=s.phase==='live';
        const detail=live && s.age<staleMs ? s.size :
            live ? '已停 '+Math.floor(s.age/1000)+' 秒' :
            view.step ? ['','连接 USB','手机授权','启动视频','接收画面'][view.step] : '';
        const eta=view.remaining?'剩余 '+view.remaining+' 秒':'';
        const state=s.phase==='live' && s.age>=staleMs ? 'stale':s.phase;
        function update(container) {
            if (container.dataset.tone!==view.tone) container.dataset.tone=view.tone;
            if (container.dataset.phase!==state) container.dataset.phase=state;
            text(container,'.state',view.headline);
            text(container,'.action',view.action);
            text(container,'.progressText',detail);
            text(container,'.eta',eta);
        }
        update(bar);
        const pending=view.tone==='waiting' || s.phase==='live';
        const key=state==='live' && s.portrait ? 'f' : pending ? 'x' : 'u';
        if (button.dataset.key!==key) {
            button.dataset.key=key;
            const keycap=document.createElement('kbd');
            keycap.textContent=key.toUpperCase();
            button.replaceChildren(keycap,{u:'连接手机',x:'停止连接',f:'全屏放映'}[key]);
        }
        if (!panel || panel.closed || !content) return;
        update(content);
        text(content,'.location',s.page?'第 '+s.page+' / '+s.total+' 页':'');
        text(content,'.mode',!s.focused?'请切回放映窗口':s.fullscreen?(s.visible?'正在展示手机':'手机已隐藏'):'窗口模式');
        text(content,'.freshness',live?'上次收到画面 · '+(s.age<1000?'刚刚':Math.floor(s.age/1000)+' 秒前'):'仅显示连接状态');
        content.querySelectorAll('.progress i').forEach((el,i)=>el.classList.toggle('filled',i<view.step));
    }
    return {toggle,render,close};
}
