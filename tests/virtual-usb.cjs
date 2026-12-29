// Browser-only transport double. Returns synthetic color frames, never opens
// USB hardware. Exercises the real browser bundle from USB transfers onward.
module.exports = function installVirtualUsb(media) {
    const usb=new EventTarget();
    Object.defineProperty(navigator,'usb',{value:usb});
    Object.defineProperty(window,'USBConnectionEvent',{value:class extends Event {
        constructor(type,{device}) {super(type);this.device=device;}
    }});
    const encoder=new TextEncoder(), decoder=new TextDecoder();
    const ascii=s=>encoder.encode(s), text=b=>decoder.decode(b);
    const stats={services:[],selected:0,packets:0,auth:0};
    window.testUSB=stats;
    const alt={interfaceClass:255,interfaceSubclass:66,interfaceProtocol:1,alternateSetting:0,
        endpoints:[{direction:'in',endpointNumber:1,packetSize:512},{direction:'out',endpointNumber:2,packetSize:512}]};
    const config={configurationValue:1,interfaces:[{interfaceNumber:0,alternates:[alt],alternate:alt}]};
    usb.requestDevice=async()=>{
        stats.selected++;
        const mode=stats.mode;
        if (mode==='cancel') throw new DOMException('synthetic','NotFoundError');
        if (mode==='blocked') throw new DOMException('synthetic','SecurityError');
        const queue=[],waiting=[];
        let header=null,tick=0,interval,videoId;
        const push=b=>{
            const result={status:'ok',data:new DataView(b.slice().buffer)};
            if (waiting.length) waiting.shift()(result);
            else queue.push(result);
        };
        function send(cmd,a,b,data=new Uint8Array()) {
            const buf=new Uint8Array(24);
            buf.set(ascii(cmd));
            const h=new DataView(buf.buffer);
            h.setUint32(4,a,true);h.setUint32(8,b,true);h.setUint32(12,data.length,true);
            h.setUint32(20,~h.getUint32(0,true),true);
            push(buf); if(data.length) push(data);
        }
        function frame(raw,flags) {
            const buf=new Uint8Array(raw.length+12);
            const v=new DataView(buf.buffer);
            v.setBigUint64(0,flags);v.setUint32(8,raw.length);buf.set(raw,12);
            send('WRTE',videoId+100,videoId,buf);
        }
        function pump() {
            if (stats.stalled || mode==='frameHold') return;
            const fixture=stats.landscape?media.wide:media.tall;
            frame(fixture.sps,1n<<63n);
            frame(fixture.idr,(1n<<62n)|BigInt(++tick*100000));
            stats.packets++;
        }
        function accept(h,data) {
            const cmd=text(new Uint8Array(h.buffer,0,4)),id=h.getUint32(4,true);
            if(cmd==='CNXN') send('AUTH',1,0,new Uint8Array(20));
            if(cmd==='AUTH' && id===3 && mode!=='authHold') {
                stats.auth++;
                send('CNXN',0x01000001,262144,ascii('device::features=fixed_push_mkdir;'));
            }
            if(cmd==='OPEN') {
                const service=text(data).replaceAll('\0','');
                stats.services.push(service);
                send('OKAY',id+100,id);
                if (service.startsWith('localabstract:scrcpy_') && mode!=='startHold') {
                    videoId=id;
                    setTimeout(()=>{send('WRTE',id+100,id,Uint8Array.of(0,104,50,54,52,0,0,0,144,0,0,1,64));
                    pump();
                    interval=setInterval(pump,100);},60);
                }
            }
            if (cmd==='WRTE') {
                send('OKAY',id+100,id);
                if (mode!=='pushHold' && data.length>=8 && text(data.subarray(-8,-4))==='DONE')
                    send('WRTE',id+100,id,ascii('OKAY\0\0\0\0'));
            }
            if(cmd==='CLSE') send('CLSE',id+100,id);
        }
        const device={
            serialNumber:'synthetic',configurations:[config],configuration:config,
            open:async()=>{if(mode==='openHold') await new Promise(()=>{});},
            claimInterface:async()=>{if(mode==='busy') throw new DOMException('synthetic','NetworkError');},
            close:async()=>{clearInterval(interval);},
            transferIn:()=>queue.length?Promise.resolve(queue.shift()):new Promise(r=>waiting.push(r)),
            transferOut:async(_,bytes)=>{
                if (!bytes.length) return;
                if(header) {const h=header;header=null;accept(h,bytes);}
                else {
                    const h=new DataView(bytes.slice().buffer);
                    if (h.getUint32(12,true)) header=h; else accept(h,new Uint8Array());
                }
            }
        };
        stats.unplug=()=>{clearInterval(interval);usb.dispatchEvent(new USBConnectionEvent('disconnect',{device}));};
        return device;
    };
};
