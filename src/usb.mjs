import {Adb, AdbDaemonTransport} from '@yume-chan/adb';
import {limits} from './link.mjs';
import {AdbDaemonWebUsbDevice, AdbDaemonWebUsbDeviceManager} from '@yume-chan/adb-daemon-webusb';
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
    const manager=AdbDaemonWebUsbDeviceManager.BROWSER;
    let raw, adb, client, decoder, stopped=false, draining=false, timeout, phase='choose';
    const disconnected=e=>{ if (e.device===raw) stop('unplug'); };
    const errorCode=()=>phase==='live'?'ended':phase+'Error';
    function stop(reason='stopped', timedOut=false) {
        if (stopped) return;
        stopped=true;
        clearTimeout(timeout);
        navigator.usb?.removeEventListener('disconnect',disconnected);
        // Mask now, before waiting for USB or a stalled subprocess to close.
        ended(reason,timedOut);
        decoder?.close();
        client?.close().catch(()=>{});
        adb?.close().catch(()=>{});
        raw?.close().catch(()=>{});
    }
    function stage(name) {
        if (stopped) throw Error('closed');
        clearTimeout(timeout);
        phase=name;
        status(name);
        if (limits[name]) {
            timeout=setTimeout(()=>{ if (phase===name) stop(errorCode(),true); },limits[name]*1000);
        }
    }
    function channelClosed() {
        // The USB disconnect event may arrive just after a failed read.
        if (stopped || draining) return;
        draining=true;
        status('closing');
        const reason=errorCode();
        setTimeout(()=>stop(reason),120);
    }
    async function run() {
        if (!manager || !globalThis.VideoDecoder || location.protocol!=='file:') return stop('unsupported');
        stage('choose');
        const device=await manager.requestDevice();
        if (stopped) return;
        if (!device) return stop('cancel');
        raw=device.raw;
        navigator.usb.addEventListener('disconnect',disconnected);
        stage('open');
        const connection=await device.connect();
        if (stopped) { await raw.close(); return; }
        stage('auth');
        const transport=await AdbDaemonTransport.authenticate({
            serial:device.serial, connection, credentialStore:ephemeralKey()
        });
        if (stopped) { await transport.close(); return; }
        adb=new Adb(transport);
        adb.disconnected.then(channelClosed,channelClosed);
        stage('push');
        const id=(crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff).toString(16);
        const path='/data/local/tmp/usb-keynote-'+id+'.jar';
        const bytes=Uint8Array.from(atob(SERVER_PAYLOAD),c=>c.charCodeAt(0));
        await AdbScrcpyClient.pushServer(adb,new Blob([bytes]).stream(),path);
        stage('start');
        client=await AdbScrcpyClient.start(adb,path,options(id));
        if (stopped) { await client.close(); return; }
        client.exited.then(channelClosed,channelClosed);
        client.output.pipeTo(new WritableStream({write(){}})).catch(channelClosed);
        stage('frame');
        const {stream}=await client.videoStream;
        if (stopped) return;
        decoder=decode(frame=>{
            if (stopped || draining) return;
            if (phase!=='live') stage('live');
            onFrame(frame);
        },()=>stop('decode'));
        await stream.pipeTo(new WritableStream({write(packet){
            if (stopped) return;
            try { decoder.write(packet); }
            catch { stop('decode'); }
        }}));
        channelClosed();
    }
    run().catch(error=>{
        if (stopped) return;
        if (phase==='choose') return stop(error?.name==='NotFoundError'?'cancel':'denied');
        if (phase==='open' && error instanceof AdbDaemonWebUsbDevice.DeviceBusyError) return stop('busy');
        if (phase==='open' && ['SecurityError','NotAllowedError'].includes(error?.name)) return stop('denied');
        if (phase==='live') return channelClosed();
        stop(errorCode());
    });
    return ()=>stop('stopped');
}
globalThis.openMirror=connect;
