import {Adb, AdbDaemonTransport} from '@yume-chan/adb';
import {AdbDaemonWebUsbDeviceManager} from '@yume-chan/adb-daemon-webusb';
import {AdbScrcpyClient, AdbScrcpyOptions3_3_3} from '@yume-chan/adb-scrcpy';
import {h264ParseConfiguration} from '@yume-chan/scrcpy';

export function options(scid) {
    return new AdbScrcpyOptions3_3_3({
        scid, tunnelForward:true, video:true, videoSource:'display', videoCodec:'h264',
        maxSize:1600, maxFps:30, videoBitRate:4500000, audio:false, control:false,
        clipboardAutosync:false, powerOn:false, sendDeviceMeta:false, cleanup:true
    });
}

function ephemeralKey() {
    return {
        *iterateKeys() {},
        async generateKey() {
            const pair = await crypto.subtle.generateKey({
                name:'RSASSA-PKCS1-v1_5', modulusLength:2048,
                publicExponent:new Uint8Array([1,0,1]), hash:'SHA-256'
            }, true, ['sign','verify']);
            return {buffer:new Uint8Array(await crypto.subtle.exportKey('pkcs8',pair.privateKey)),
                name:'USB-Keynote'};
        }
    };
}

export function decode(onFrame, onError) {
    let config, header;
    const decoder = new VideoDecoder({
        output(frame) {
            try { onFrame(frame); } catch { onError(); } finally { frame.close(); }
        },
        error:onError
    });
    return {
        write(packet) {
            if (packet.type === 'configuration') {
                const s = h264ParseConfiguration(packet.data);
                const code = [s.profileIndex,s.constraintSet,s.levelIndex].map(n=>n.toString(16).padStart(2,'0')).join('');
                config = {codec:'avc1.'+code, optimizeForLatency:true};
                header = packet.data;
                return;
            }
            if (!config || decoder.decodeQueueSize > 24) throw Error('stream');
            let data = packet.data;
            if (header) {
                if (!packet.keyframe) return;
                decoder.configure(config);
                data = new Uint8Array(header.length+packet.data.length);
                data.set(header);
                data.set(packet.data,header.length);
                header = null;
            }
            decoder.decode(new EncodedVideoChunk({ type:packet.keyframe?'key':'delta',
                timestamp:Number(packet.pts ?? 0), data }));
        },
        close() { if (decoder.state !== 'closed') decoder.close(); }
    };
}

// No TCP relay, desktop capture, audio, control or clipboard connection.
// The only operations after authorization are staging and starting the
// pinned scrcpy server, then reading its display stream over ADB via WebUSB.
function connect(onFrame, status, ended) {
    let raw, adb, client, decoder, stopped=false, timeout;
    const verify = () => { if (stopped) throw Error('closed'); };
    function stop() {
        if (stopped) return;
        stopped=true;
        clearTimeout(timeout);
        decoder?.close();
        navigator.usb?.removeEventListener('disconnect',disconnected);
        client?.close().catch(()=>{});
        adb?.close().catch(()=>{});
        raw?.close().catch(()=>{});
        ended();
    }
    const disconnected = e => { if (e.device === raw) stop(); };
    const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
    async function run() {
        if (!manager || !globalThis.VideoDecoder || location.protocol !== 'file:') {
            status('请在桌面 Chrome 或 Edge 打开本地文件，需 WebUSB 和 H.264 支持');
            return stop();
        }
        status('选择 USB 手机');
        const device = await manager.requestDevice();
        verify();
        if (!device) { status('未连接'); return stop(); }
        raw=device.raw;
        navigator.usb.addEventListener('disconnect',disconnected);
        timeout=setTimeout(()=>{ status('连接超时，请重试'); stop(); },60000);
        status('检查 USB 权限和占用');
        const connection=await device.connect();
        if (stopped) { await raw.close(); return; }
        status('请在手机上允许本次 USB 调试');
        const transport=await AdbDaemonTransport.authenticate({
            serial:device.serial, connection, credentialStore:ephemeralKey()
        });
        if (stopped) { await transport.close(); return; }
        adb=new Adb(transport);
        adb.disconnected.then(stop,stop);
        status('正在连接视频');
        const id=(crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff).toString(16);
        const path='/data/local/tmp/usb-keynote-'+id+'.jar';
        const bytes=Uint8Array.from(atob(SERVER_PAYLOAD),c=>c.charCodeAt(0));
        await AdbScrcpyClient.pushServer(adb,new Blob([bytes]).stream(),path);
        verify();
        client=await AdbScrcpyClient.start(adb,path,options(id));
        if (stopped) { await client.close(); return; }
        client.exited.then(stop,stop);
        client.output.pipeTo(new WritableStream({write(){}})).catch(stop);
        const {stream}=await client.videoStream;
        verify();
        decoder=decode(frame=>{
            if (stopped) return;
            clearTimeout(timeout);
            onFrame(frame);
        },stop);
        await stream.pipeTo(new WritableStream({write:packet=>decoder.write(packet)}));
        stop();
    }
    run().catch(()=>{
        if (!stopped) {
            status(!raw?'未选择设备':!adb?'USB 不可用，请检查调试授权、USB 驱动与 ADB 占用':'视频不可用，请检查编码支持或重新连接');
            stop();
        }
    });
    return stop;
}
globalThis.openMirror=connect;
