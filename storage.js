import {blankLearning, validateLearning} from './engine.js';
import {blankState,validateState,validateCatalog} from './core.js';
const KEY='learningapp.state.v1';
export function readState(){
 try{const raw=localStorage.getItem(KEY);return {state:raw?validateState(JSON.parse(raw)):blankState(),warning:''};}
 catch{return {state:blankState(),warning:'Progresul local nu poate fi citit. Exportă datele înainte de a continua, dacă sunt disponibile.'};}
}
export function writeState(s){localStorage.setItem(KEY,JSON.stringify(validateState(s)));}
function openDB(){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('Stocarea offline nu este disponibilă.'));return;}const r=indexedDB.open('learningapp.library.v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('packs');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Închide celelalte ferestre ale aplicației.'));});}
async function transact(mode,operation){const db=await openDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('packs',mode);const r=operation(tx.objectStore('packs'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Operațiune anulată.'));});}finally{db.close();}}
export async function readLearning() {
 const saved = await transact('readonly', store => store.get('learning'));
 return saved ? validateLearning(saved) : blankLearning();
}
export async function writeLearning(value) {
 return transact('readwrite', store => store.put(validateLearning(value), 'learning'));
}
export async function readCatalog(){const local=await transact('readonly',s=>s.get('active'));if(local)return validateCatalog(local);return null;}
export async function saveCatalog(c){await transact('readwrite',s=>s.put(validateCatalog(c),'active'));}
export async function clearCatalog(){await transact('readwrite',s=>s.delete('active'));}
export function downloadJSON(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export async function parseFile(file,max=20*1024*1024){if(!file||file.size>max)throw Error('Fișier absent sau mai mare de 20 MB.');return JSON.parse(await file.text());}
