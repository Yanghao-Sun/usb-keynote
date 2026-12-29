import {build} from 'esbuild';
import {readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const read=name=>readFileSync(name,'utf8');
const release='v3.3.3', artifact='scrcpy-server-'+release;
const url='https://github.com/Genymobile/scrcpy/releases/download/'+release+'/'+artifact;
const sha='7e70323ba7f259649dd4acce97ac4fefbae8102b2c6d91e2e7be613fd5354be0';
mkdirSync('.cache',{recursive:true});
const server='.cache/'+artifact;
if (!existsSync(server)) execFileSync('curl',['--proto','=https','-fsSL',url,'-o',server]);
const bytes=readFileSync(server);
if (createHash('sha256').update(bytes).digest('hex')!==sha) throw Error('scrcpy server hash mismatch');
const notices = new Set();
const packages = readdirSync('node_modules/@yume-chan').sort().map(name=>{
    const root='node_modules/@yume-chan/'+name;
    const p=JSON.parse(read(root+'/package.json'));
    notices.add(read(root+'/LICENSE').trim());
    return p.name+' '+p.version;
});
const license = [artifact,url,sha,read('lib/scrcpy-LICENSE'),packages.join('\n'),...notices].join('\n\n');
async function bundle(entry,define) {
    const result=await build({entryPoints:['src/'+entry+'.mjs'], bundle:true, format:'iife', write:false,
        target:'chrome120', minify:true, legalComments:'none', define});
    const code=result.outputFiles[0].text;
    if (/<\/script/i.test(code)) throw Error('Unescaped script terminator');
    return code;
}
const usb=await bundle('usb',{SERVER_PAYLOAD:JSON.stringify(bytes.toString('base64'))});
const main=await bundle('host',{CALIBRATION:JSON.stringify(read('src/calibration.in'))});
const html=read('src/shell.in').replace('/*USB*/',()=>usb).replace('/*MAIN*/',()=>main)
    .replace('<!--NOTICES-->',()=>'<!--\n'+license.replaceAll('-->','-- >')+'\n-->');
writeFileSync('projector.html',html);
const digest=createHash('sha256').update(html).digest('hex');
writeFileSync('SHA256SUMS',digest+'  projector.html\n');
console.log('Built projector.html',digest);
