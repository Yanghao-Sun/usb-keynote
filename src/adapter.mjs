// The deck never owns the USB device. It sees only navigation commands in a
// script-only sandbox. The transparent left lane looks through to the host.
const layout = `
html,body,#thehouse,#projection,#stage{margin:0!important;width:1920px!important;height:1080px!important;background:transparent!important;overflow:hidden!important}
#projection,#stage{transform:none!important;position:absolute!important;inset:0!important}
#control,#read,#unhide,#sheet,#toast,#partner,.firstGuest,.soundControl{display:none!important}
#slide{position:absolute!important;left:484px!important;top:0!important;width:1436px!important;height:1080px!important;overflow:hidden!important}
#stage.isTitle #slide{left:0!important;width:1920px!important;background-color:#071124!important}
*,*::before,*::after{cursor:none!important}
`;

function bridge() {
    const slide = document.querySelector('#slide'), stage = document.querySelector('#stage');
    const total = () => document.querySelectorAll('#rail [data-select]').length;
    function report() {
        parent.postMessage({ kind:'slide', page:Number(slide.dataset.page),
            step:Number(slide.dataset.step || 1), total:total(), title:stage.classList.contains('isTitle') }, '*');
    }
    new MutationObserver(report).observe(slide, { attributes:true, attributeFilter:['data-page','data-step'] });
    report();
    addEventListener('message', e => {
        if (e.source !== parent || e.data?.kind !== 'navigate') return;
        const {key, page} = e.data;
        if (Number.isInteger(page) && page > 0 && page <= total()) {
            document.querySelector('#rail [data-select="'+ (page-1) +'"]')?.click();
        } else if (['ArrowLeft','ArrowRight','Home','End','r','l'].includes(key)) {
            document.body.dispatchEvent(new KeyboardEvent('keydown',{ key, bubbles:true, cancelable:true }));
        }
    });
}

export function adapt(html) {
    if (!['stage','partner','slide','rail'].every(id=>html.includes('id="'+id+'"')) ||
        !html.includes('isTitle') || !html.includes('data-select') ||
        !html.includes('</head>') || !html.includes('</body>')) throw Error('layout');
    // Drop the preview lane, packaged audio and actor texture set before parsing.
    html = html.replace(/<aside\b[^>]*\bid="partner"[^>]*>[\s\S]*?<\/aside>/i, '<aside id="partner" hidden></aside>')
        .replace(/window\.score\s*=\s*["']data:audio\/[^"']*["']\s*;/g, 'window.score="";')
        .replace(/window\.duetArt\s*=\s*\{[^\n]*?\}\s*;(?=\s*window\.score)/g, 'window.duetArt=null;');
    if (/data:audio\/|<audio\b|<video\b|\bid="guest"|\bid="still"|window\.duetArt\s*=\s*\{/i.test(html))
        throw Error('unsupported media');
    // Replace the single preview actor and remove its self-scheduling paint loop.
    const actor = /([,; ][\w$]+)\s*=\s*[\w$]+\([\w$]+\(["']#guest["']\)\)/;
    if (actor.test(html)) {
        html = html.replace(actor, '$1={paint(){}}');
        const loop = /function\s+([\w$]+)\([^()]*\)\{[^{}]*?\.paint\([^{}]*?requestAnimationFrame\(\1\)\s*;?\}\s*requestAnimationFrame\(\1\)\s*;?/;
        if (!loop.test(html)) throw Error('preview loop');
        html = html.replace(loop, '');
    }
    if (/["']#guest["']/.test(html)) throw Error('preview actor');
    // Sandboxed srcdoc has no address bar to update. Keep hash routing local.
    html = html.replaceAll('history.replaceState(', '(()=>{})(');
    return html.replace('</head>', () => '<style>'+layout+'</style></head>')
        .replace(/<body\s*>/i, '<body class="theater">')
        .replace('</body>', () => '<script>('+bridge.toString()+')()<\/script></body>');
}

// Import a prior portable player locally. Only decode its inert deck payload.
// The old player, its connection code and any host markup are never executed.
export function extractSlides(html) {
    const marker='<script type="application/octet-stream" id="preset">';
    const start=html.indexOf(marker);
    if (start<0) return html;
    const end=html.indexOf('</script>',start+marker.length);
    if (end<=start+marker.length) throw Error('no local deck');
    const raw=atob(html.slice(start+marker.length,end));
    return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,c=>c.charCodeAt(0)));
}
