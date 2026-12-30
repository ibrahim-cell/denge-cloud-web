import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'scripts/assets/denge-wallet-192.png.base64');
const target = resolve(root, 'public/assets/brand/denge-wallet-192.png');
const encoded = readFileSync(source, 'utf8').replace(/\\s+/g, '');
if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('Invalid Denge icon base64 source.');

const sourcePng = Buffer.from(encoded, 'base64');
const signature = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
if (!sourcePng.subarray(0,8).equals(signature)) throw new Error('Invalid Denge PNG signature.');

function crc32(buffer) {
  let crc=0xffffffff;
  for (const byte of buffer) {
    crc^=byte;
    for(let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
function makeChunk(type,data) {
  const name=Buffer.from(type,'ascii'), len=Buffer.alloc(4), crc=Buffer.alloc(4);
  len.writeUInt32BE(data.length,0);
  crc.writeUInt32BE(crc32(Buffer.concat([name,data])),0);
  return Buffer.concat([len,name,data,crc]);
}
function paeth(a,b,c) {
  const p=a+b-c, pa=Math.abs(p-a), pb=Math.abs(p-b), pc=Math.abs(p-c);
  return pa<=pb&&pa<=pc?a:pb<=pc?b:c;
}

const chunks=[]; let offset=8;
while(offset<sourcePng.length) {
  if(offset+12>sourcePng.length) throw new Error('Truncated PNG chunk.');
  const length=sourcePng.readUInt32BE(offset), end=offset+12+length;
  if(end>sourcePng.length) throw new Error('Invalid PNG chunk length.');
  const type=sourcePng.toString('ascii',offset+4,offset+8);
  chunks.push({type,data:sourcePng.subarray(offset+8,offset+8+length),raw:sourcePng.subarray(offset,end)});
  offset=end; if(type==='IEND') break;
}

const ihdr=chunks.find(c=>c.type==='IHDR')?.data;
if(!ihdr||ihdr.length!==13) throw new Error('Missing PNG header.');
const width=ihdr.readUInt32BE(0),height=ihdr.readUInt32BE(4);
const depth=ihdr[8],color=ihdr[9],interlace=ihdr[12];
if(width!==192||height!==192||depth!==8||![2,3,6].includes(color)||interlace!==0) {
  throw new Error('Unsupported Denge icon PNG format.');
}

const sourceBpp=color===3?1:color===2?3:4;
const sourceRowBytes=width*sourceBpp;
const packed=inflateSync(Buffer.concat(chunks.filter(c=>c.type==='IDAT').map(c=>c.data)));
if(packed.length!==height*(sourceRowBytes+1)) throw new Error('Unexpected PNG pixel stream length.');

const decoded=Buffer.alloc(height*sourceRowBytes);
for(let y=0;y<height;y++) {
  const src=y*(sourceRowBytes+1),dst=y*sourceRowBytes,filter=packed[src];
  for(let i=0;i<sourceRowBytes;i++) {
    const raw=packed[src+1+i],left=i>=sourceBpp?decoded[dst+i-sourceBpp]:0;
    const up=y?decoded[dst-sourceRowBytes+i]:0;
    const upperLeft=y&&i>=sourceBpp?decoded[dst-sourceRowBytes+i-sourceBpp]:0;
    let predictor=0;
    if(filter===1) predictor=left;
    else if(filter===2) predictor=up;
    else if(filter===3) predictor=Math.floor((left+up)/2);
    else if(filter===4) predictor=paeth(left,up,upperLeft);
    else if(filter!==0) throw new Error('Unsupported PNG filter '+filter);
    decoded[dst+i]=(raw+predictor)&255;
  }
}

const rgba=Buffer.alloc(width*height*4);
if(color===3) {
  const palette=chunks.find(c=>c.type==='PLTE')?.data;
  const transparency=chunks.find(c=>c.type==='tRNS')?.data;
  if(!palette||palette.length%3!==0) throw new Error('Indexed PNG palette is missing or invalid.');
  for(let p=0;p<width*height;p++) {
    const index=decoded[p],pi=index*3,oi=p*4;
    if(pi+2>=palette.length) throw new Error('Indexed PNG refers to a missing palette color.');
    rgba[oi]=palette[pi];rgba[oi+1]=palette[pi+1];rgba[oi+2]=palette[pi+2];
    rgba[oi+3]=transparency&&index<transparency.length?transparency[index]:255;
  }
} else if(color===2) {
  for(let p=0;p<width*height;p++) {
    const si=p*3,oi=p*4;
    rgba[oi]=decoded[si];rgba[oi+1]=decoded[si+1];rgba[oi+2]=decoded[si+2];rgba[oi+3]=255;
  }
} else {
  decoded.copy(rgba);
}

const navy=[12,26,53],edgeBand=8; let cleaned=0;
for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
  if(Math.min(x,y,width-1-x,height-1-y)>=edgeBand) continue;
  const i=(y*width+x)*4,r=rgba[i],g=rgba[i+1],b=rgba[i+2];
  if((r+g+b)/3>=105 && Math.max(r,g,b)-Math.min(r,g,b)<=58) {
    rgba[i]=navy[0];rgba[i+1]=navy[1];rgba[i+2]=navy[2];cleaned++;
  }
}

const outIhdr=Buffer.from(ihdr);
outIhdr[8]=8;outIhdr[9]=6;outIhdr[12]=0;
const rows=Buffer.alloc(height*(width*4+1));
for(let y=0;y<height;y++) {
  const at=y*(width*4+1);rows[at]=0;
  rgba.copy(rows,at+1,y*width*4,(y+1)*width*4);
}
const compressed=deflateSync(rows,{level:9});
const outChunks=[];let wroteIdat=false;
for(const chunk of chunks) {
  if(chunk.type==='IHDR') outChunks.push(makeChunk('IHDR',outIhdr));
  else if(chunk.type==='IDAT') {
    if(!wroteIdat) outChunks.push(makeChunk('IDAT',compressed));
    wroteIdat=true;
  } else if(chunk.type==='PLTE'||chunk.type==='tRNS') {
    continue;
  } else outChunks.push(chunk.raw);
}
if(!wroteIdat) throw new Error('PNG image data missing.');
const cleanPng=Buffer.concat([signature,...outChunks]);
mkdirSync(dirname(target),{recursive:true});writeFileSync(target,cleanPng);

// Build a dedicated browser-tab favicon from the cleaned master icon.
const faviconSize=32,scale=width/faviconSize;
const faviconPixels=Buffer.alloc(faviconSize*faviconSize*4);
for(let y=0;y<faviconSize;y++) for(let x=0;x<faviconSize;x++) {
  let r=0,g=0,b=0,a=0,count=0;
  for(let sy=0;sy<scale;sy++) for(let sx=0;sx<scale;sx++) {
    const i=((y*scale+sy)*width+(x*scale+sx))*4;
    r+=rgba[i];g+=rgba[i+1];b+=rgba[i+2];a+=rgba[i+3];count++;
  }
  const o=(y*faviconSize+x)*4;
  faviconPixels[o]=Math.round(r/count);faviconPixels[o+1]=Math.round(g/count);
  faviconPixels[o+2]=Math.round(b/count);faviconPixels[o+3]=Math.round(a/count);
}
const faviconRows=Buffer.alloc(faviconSize*(faviconSize*4+1));
for(let y=0;y<faviconSize;y++) {
  const at=y*(faviconSize*4+1);faviconRows[at]=0;
  faviconPixels.copy(faviconRows,at+1,y*faviconSize*4,(y+1)*faviconSize*4);
}
const faviconHeader=Buffer.alloc(13);
faviconHeader.writeUInt32BE(faviconSize,0);faviconHeader.writeUInt32BE(faviconSize,4);
faviconHeader[8]=8;faviconHeader[9]=6;faviconHeader[10]=0;faviconHeader[11]=0;faviconHeader[12]=0;
const faviconPng=Buffer.concat([signature,makeChunk('IHDR',faviconHeader),makeChunk('IDAT',deflateSync(faviconRows,{level:9})),makeChunk('IEND',Buffer.alloc(0))]);
writeFileSync(resolve(root,'public/assets/brand/denge-wallet-32.png'),faviconPng);
console.log('Prepared Denge icons: 192x192 master and 32x32 favicon; cleaned '+cleaned+' pale edge pixels.');
