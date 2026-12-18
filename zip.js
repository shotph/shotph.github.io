const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let b=0;b<8;b++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
export async function crc32(blob){
  let acc=0xffffffff;const r=blob.stream().getReader();
  try{while(true){const {done,value}=await r.read();if(done)break;for(let i=0;i<value.length;i++)acc=(acc>>>8)^crcTable[(acc^value[i])&255];}}
  finally{r.releaseLock();}
  return (acc^0xffffffff)>>>0;
}
function section(len,put){const b=new Uint8Array(len),view=new DataView(b.buffer);put((i,v)=>view.setUint16(i,v,true),(i,v)=>view.setUint32(i,v,true));return b;}
function safeName(file,index){const cleaned=file.name.normalize('NFC').replace(/[\/\\:\u0000-\u001f\u007f]/g,'_').replace(/^\.+/,'').slice(0,120);return `${String(index+1).padStart(3,'0')}-${cleaned||'photo'}`;}
export async function zipFromFiles(files,progress=()=>{}){
  const all=[],central=[];let offset=0,centralBytes=0;const enc=new TextEncoder();
  for(let n=0;n<files.length;n++){
    const f=files[n],name=enc.encode(safeName(f,n)),crc=await crc32(f),size=f.size;
    const local=section(30,(u16,u32)=>{u32(0,0x04034b50);u16(4,20);u16(6,0x0800);u16(12,0x21);u32(14,crc);u32(18,size);u32(22,size);u16(26,name.length);});
    const entry=section(46,(u16,u32)=>{u32(0,0x02014b50);u16(4,20);u16(6,20);u16(8,0x0800);u16(14,0x21);u32(16,crc);u32(20,size);u32(24,size);u16(28,name.length);u32(42,offset);});
    central.push(entry,name);centralBytes+=entry.length+name.length;all.push(local,name,f);offset+=local.length+name.length+size;progress(n+1);
  }
  const end=section(22,(u16,u32)=>{u32(0,0x06054b50);u16(8,files.length);u16(10,files.length);u32(12,centralBytes);u32(16,offset);});
  return new Blob([...all,...central,end],{type:'application/zip'});
}
