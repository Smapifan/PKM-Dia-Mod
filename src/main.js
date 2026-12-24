import {applyIps} from "./ips.js";
const el = (id) => document.getElementById(id);
let sourceRom=null, patchedRom=null, patchData=null, saveData=null;
let romName="patched.nds", saveName="game.sav";
function download(data,name,type="application/octet-stream"){
 const url=URL.createObjectURL(new Blob([data],{type}));
 const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function formatBytes(n){return n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KiB":(n/1048576).toFixed(2)+" MiB";}
function safeName(name,fallback){return(name||fallback).replace(/[^a-zA-Z0-9._-]/g,"_");}
el("romFile").addEventListener("change",async e=>{
 const f=e.target.files?.[0];if(!f)return;
 sourceRom=new Uint8Array(await f.arrayBuffer());patchedRom=null;
 romName=safeName(f.name.replace(/\.(nds|srl)$/i,""),"rom")+"_patched.nds";
 const valid=sourceRom.length>=0x160,code=valid?String.fromCharCode(...sourceRom.slice(0x0c,0x10)):"—";
 el("romInfo").textContent=f.name+" · "+formatBytes(f.size)+" · Game Code: "+code;el("romInfo").classList.remove("muted");
 el("applyBtn").disabled=!patchData;el("exportRomBtn").disabled=true;
 el("patchStatus").textContent=valid?"ROM lokal geladen. Prüfe, ob der Patch zu genau dieser ROM-Version gehört.":"Datei ist ungewöhnlich klein für eine NDS-ROM. Kompatibilität kann nicht bestätigt werden.";
});
el("patchFile").addEventListener("change",async e=>{
 const f=e.target.files?.[0];if(!f)return;patchData=await f.arrayBuffer();
 el("patchInfo").textContent=f.name+" · "+formatBytes(f.size);el("patchInfo").classList.remove("muted");
 el("applyBtn").disabled=!sourceRom;patchedRom=null;el("exportRomBtn").disabled=true;
 el("patchStatus").textContent="Patch geladen. Bereit zum Anwenden.";
});
el("applyBtn").addEventListener("click",()=>{
 if(!sourceRom||!patchData)return;
 try{patchedRom=applyIps(sourceRom,patchData);el("exportRomBtn").disabled=false;el("patchStatus").textContent="Patch erfolgreich angewendet. Original-ROM bleibt unverändert. Du kannst jetzt die gepatchte ROM exportieren.";}
 catch(err){patchedRom=null;el("exportRomBtn").disabled=true;el("patchStatus").textContent="Patch fehlgeschlagen: "+err.message;}
});
el("exportRomBtn").addEventListener("click",()=>{if(patchedRom)download(patchedRom,romName);});
el("saveFile").addEventListener("change",async e=>{
 const f=e.target.files?.[0];if(!f)return;saveData=await f.arrayBuffer();saveName=safeName(f.name,"game.sav");
 el("saveInfo").textContent=f.name+" · "+formatBytes(f.size);el("saveInfo").classList.remove("muted");
 el("exportSaveBtn").disabled=false;el("clearSaveBtn").disabled=false;el("saveStatus").textContent="Spielstand lokal geladen und bereit zum Exportieren.";
});
el("exportSaveBtn").addEventListener("click",()=>{if(!saveData)return;download(saveData,saveName);el("saveStatus").textContent="Spielstand exportiert. Die geladene Datei bleibt unverändert.";});
el("clearSaveBtn").addEventListener("click",()=>{
 saveData=null;el("saveFile").value="";el("saveInfo").textContent="Kein Spielstand geladen.";el("saveInfo").classList.add("muted");
 el("exportSaveBtn").disabled=true;el("clearSaveBtn").disabled=true;el("saveStatus").textContent="Spielstand aus dem Arbeitsspeicher entfernt. Deine Originaldatei bleibt unverändert.";
});