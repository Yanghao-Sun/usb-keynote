import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {adapt} from '../src/adapter.mjs';
import {options} from '../src/usb.mjs';

const demo=readFileSync('src/calibration.in','utf8');
test('the calibration deck uses the same adapter as real slides',()=>{
    const out=adapt(demo);
    assert(out.includes('width:1436px'));
    assert(out.includes('left:484px'));
    assert(out.includes('class="theater"'));
    assert.throws(()=>adapt('<html><body>Other content</body></html>'));
    assert.throws(()=>adapt(demo.replace('</body>','<video></video></body>')));
});
test('drop a preview and fail closed on an unexpected actor',()=>{
    const preview=demo.replace('</aside>','<canvas id="guest"></canvas></aside>')
        .replace('</body>', '<script>let a=init(q("#guest"));function f(t){a.paint(t),requestAnimationFrame(f)}requestAnimationFrame(f);<\/script></body>');
    const converted=adapt(preview);
    assert(!converted.includes('#guest'));
    assert(!converted.includes('id="guest"'));
    assert(!converted.includes('requestAnimationFrame(f)'));
    assert.throws(()=>adapt(preview.replace('a.paint','a.other')));
});
test('only the display video socket is enabled',()=>{
    const config=options('abc');
    assert.equal(config.version,'3.3.3');
    const args=config.serialize();
    for (const arg of ['audio=false','control=false','power_on=false','send_device_meta=false','clipboard_autosync=false','tunnel_forward=true'])
        assert(args.includes(arg));
    assert.equal(config.value.videoSource,'display');
    assert.equal(config.value.cleanup,true);
    assert.equal(config.value.videoCodec,'h264');
});
test('portable artifact contains no preset deck and is checksum matched',()=>{
    const file=readFileSync('projector.html','utf8');
    assert(file.includes('id="preset"></script>'));
    assert(file.includes("connect-src 'none'"));
    assert(!/data:audio\/|getUserMedia|getDisplayMedia|MediaRecorder|RTCPeerConnection/.test(file));
    const hash=createHash('sha256').update(file).digest('hex');
    assert.equal(hash,readFileSync('SHA256SUMS','utf8').split(' ')[0]);
});
