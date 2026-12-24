// IPS patch parser/applicator. The patch and ROM stay in the browser.
export function applyIps(source, patchBuffer) {
  const patch = new Uint8Array(patchBuffer);
  const sig = new TextDecoder().decode(patch.slice(0,5));
  if(sig !== "PATCH") throw new Error("Ungültige IPS-Datei: PATCH-Signatur fehlt.");
  const out = [...source];
  let p = 5, ended = false;
  while(p < patch.length){
    if(patch[p]===0x45 && patch[p+1]===0x4f && patch[p+2]===0x46){p+=3;ended=true;break;}
    if(p+5>patch.length) throw new Error("IPS-Datei ist abgeschnitten.");
    const offset=(patch[p]<<16)|(patch[p+1]<<8)|patch[p+2]; p+=3;
    const size=(patch[p]<<8)|patch[p+1]; p+=2;
    if(size>0){
      if(p+size>patch.length) throw new Error("IPS-Datensatz ist unvollständig.");
      for(let i=0;i<size;i++) out[offset+i]=patch[p+i];
      p+=size;
    }else{
      if(p+3>patch.length) throw new Error("IPS-RLE-Datensatz ist unvollständig.");
      const count=(patch[p]<<8)|patch[p+1], value=patch[p+2]; p+=3;
      if(count===0) throw new Error("Leerer IPS-RLE-Datensatz.");
      for(let i=0;i<count;i++) out[offset+i]=value;
    }
  }
  if(!ended) throw new Error("IPS-Endmarker EOF fehlt.");
  return new Uint8Array(out);
}
