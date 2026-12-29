import assert from 'node:assert/strict';
import {test} from 'node:test';
import {describe,limits,staleMs,retryMs} from '../src/link.mjs';
import {extractSlides} from '../src/adapter.mjs';

const state=(phase,patch={})=>describe({phase,elapsed:0,age:0,fullscreen:false,focused:true,portrait:true,failures:0,...patch});
test('stage budgets count down independently and timeouts have specific recovery advice',()=>{
    for(const [stage,seconds] of Object.entries(limits)){
        assert.equal(state(stage).remaining,seconds);
        assert.equal(state(stage,{elapsed:seconds*1000-1}).remaining,1);
        const bad=state(stage+'Error',{timedOut:true});
        assert.match(bad.headline,/超时/);assert.match(bad.action,/U/);
    }
    assert.match(state('auth').action,/解锁/);
    assert.match(state('auth',{elapsed:12100}).action,/重插/);
    assert.match(state('busy').action,/占用/);
    assert.match(state('unplug').action,/插好/);
    assert.doesNotMatch(state('denied').action,/重插/);
});
test('stale, lost, muted and showing states stay distinct',()=>{
    const live=patch=>state('live',{fullscreen:true,...patch});
    assert.match(live({armed:true,visible:true}).headline,/正在投屏/);
    assert.match(live({armed:true,title:true}).headline,/首页隐藏/);
    assert.match(live({age:staleMs}).action,/先等/);
    assert.match(live({age:retryMs}).action,/Esc.*X.*U/);
    assert.match(live({age:1}).action,/V/);
    assert.match(live({portrait:false}).action,/竖屏/);
    assert.match(live({focused:false}).action,/切回/);
    assert.doesNotMatch(state('frameError').action,/重新打开/);
    assert.match(state('frameError',{failures:2}).action,/重新打开放映文件/);
});
test('only the inert slide payload of an earlier portable file is loaded',()=>{
    const wrap=body=>'<script>throw 1</script><script type="application/octet-stream" id="preset">'+body+'</script>';
    const slides='测试 / slides';
    assert.equal(extractSlides(wrap(Buffer.from(slides).toString('base64'))),slides);
    assert.throws(()=>extractSlides(wrap('')));
    assert.throws(()=>extractSlides(wrap('not:base64')));
    assert.equal(extractSlides(slides),slides);
});
