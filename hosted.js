/* Froçaí ERP: hosted bridge.
   The app was written for Claude's page runtime (window.claude.use('db'|'assets'|'sample'...)).
   This file provides the same interface on your own website, using Firebase for the database,
   sign-in and files, and a small Cloudflare Worker for reading sheet photos with Claude. */
(function(){
'use strict';
const CFG=window.FROCAI_CONFIG||{};
const FB=CFG.firebase||{};
const configured=!!(FB.apiKey&&FB.projectId&&FB.appId&&!/PASTE/i.test(FB.apiKey+FB.projectId+FB.appId));
window.__fbConfigured=configured;window.__fbReady=false;window.__fbUser=null;
const V='10.14.1',B='https://www.gstatic.com/firebasejs/'+V+'/';
let M=null,loading=null;
const subs=[];

/* Firestore refuses nested arrays; keep them as JSON strings and restore on read */
function enc(v){if(Array.isArray(v))return v.map(x=>Array.isArray(x)?{__nest:JSON.stringify(x)}:enc(x));
 if(v&&typeof v==='object'){const o={};for(const k in v)if(v[k]!==undefined)o[k]=enc(v[k]);return o}return v}
function dec(v){if(Array.isArray(v))return v.map(dec);
 if(v&&typeof v==='object'){if(Object.keys(v).length===1&&typeof v.__nest==='string')return JSON.parse(v.__nest);const o={};for(const k in v)o[k]=dec(v[k]);return o}return v}

function load(){
 if(loading)return loading;
 loading=(async()=>{
  if(!configured)throw new Error('not configured');
  const [app,auth,fs]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-firestore.js')]);
  const a=app.initializeApp(FB);
  const au=auth.getAuth(a);
  let db;
  try{db=fs.initializeFirestore(a,{localCache:fs.persistentLocalCache({tabManager:fs.persistentMultipleTabManager()})})}catch(e){db=fs.getFirestore(a)}
  M={app,auth,fs,a,au,db};
  auth.onAuthStateChanged(au,u=>{window.__fbUser=u||null;window.__fbReady=true;attachAll();if(window.__onAuth)window.__onAuth(u||null)});
  return M})();
 return loading}

/* ---------- live listeners, started only after sign-in ---------- */
const SCOPED={attendance:'uid',leaves:'uid'}; // staff may read only their own records in these collections
function attach(s){
 if(s.unsub||!M||!window.__fbUser)return;
 const me=window.__fbUser.uid;
 const sub=(q,scoped)=>M.fs.onSnapshot(q,snap=>{s.cb({docs:snap.docs.map(d=>({id:d.id,data:()=>dec(d.data())}))})},
  e=>{ // no permission: first try the "only mine" query, otherwise treat the collection as empty (for example recipes for the operations team)
   s.unsub=null;
   if(e&&e.code==='permission-denied'){
    if(SCOPED[s.col]&&!scoped){s.unsub=sub(M.fs.query(M.fs.collection(M.db,s.col),M.fs.where(SCOPED[s.col],'==',me)),true);return}
    s.cb({docs:[]})}
   else if(s.err)s.err(e)});
 s.unsub=sub(M.fs.collection(M.db,s.col),false)}
function attachAll(){
 if(window.__fbUser)subs.forEach(attach);
 else subs.forEach(s=>{if(s.unsub){s.unsub();s.unsub=null}})}
function reattach(){subs.forEach(s=>{if(s.unsub){s.unsub();s.unsub=null}});attachAll()}

function dbApi(){return{
 collection:col=>({
  doc:id=>({
   set:async d=>{await load();M.fs.setDoc(M.fs.doc(M.db,col,id),enc(d)).catch(e=>{if(window.__onWriteError)window.__onWriteError(e)})},
   delete:async()=>{await load();M.fs.deleteDoc(M.fs.doc(M.db,col,id)).catch(e=>{if(window.__onWriteError)window.__onWriteError(e)})}}),
  onSnapshot:(cb,err)=>{const s={col,cb,err,unsub:null};subs.push(s);attach(s)}}),
 /* used by the one-time data import */
 batchSet:async(col,docs,progress)=>{await load();
  for(let i=0;i<docs.length;i+=400){const b=M.fs.writeBatch(M.db);docs.slice(i,i+400).forEach(d=>b.set(M.fs.doc(M.db,col,d.id),enc(d),{merge:true}));await b.commit();if(progress)progress(Math.min(docs.length,i+400),docs.length)}}
}}

/* ---------- files: small files are kept as documents in the database ---------- */
const FILEMAX=760*1024;
const urlCache={},pending={};
function toDataUrl(blob){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)})}
async function shrink(blob){
 if(!/^image\//.test(blob.type))return blob;
 const bmp=await createImageBitmap(blob);let side=1600,q=.82,out=blob;
 for(let i=0;i<5;i++){const k=Math.min(1,side/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  out=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(out&&out.size<=FILEMAX)return out;side*=.78;q=Math.max(.5,q-.08)}
 return out}
async function assetsApi(){await load();return{
 upload:async blob=>{
  let b=await shrink(blob);
  if(b.size>FILEMAX)throw new Error('This file is too large ('+Math.round(b.size/1024)+' KB). The limit is about 700 KB. Use a photo or a smaller PDF.');
  const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const data=await toDataUrl(b);
  await M.fs.setDoc(M.fs.doc(M.db,'files',id),{id,name:blob.name||'file',type:b.type||blob.type||'',size:b.size,data,at:new Date().toISOString(),by:window.__fbUser?window.__fbUser.uid:''});
  urlCache[id]=URL.createObjectURL(b);
  return{id,url:urlCache[id],sizeBytes:b.size,contentType:b.type}}}}
window.__fileUrl=function(id){
 if(urlCache[id])return urlCache[id];
 if(!pending[id]&&M&&window.__fbUser){pending[id]=load().then(()=>M.fs.getDoc(M.fs.doc(M.db,'files',id))).then(async snap=>{
   if(!snap.exists())return;const d=snap.data();const r=await fetch(d.data);urlCache[id]=URL.createObjectURL(await r.blob());
   if(window.__onFile)window.__onFile(id)}).catch(()=>{delete pending[id]})}
 return '#'};

/* ---------- Claude reading sheets, through your own Worker ---------- */
const b64=blob=>toDataUrl(blob).then(u=>u.split(',')[1]);
async function sampleApi(){
 if(!CFG.claudeProxy||/PASTE/i.test(CFG.claudeProxy))return null;
 const call=async body=>{
  await load();const u=window.__fbUser;if(!u){const e=new Error('sign in');e.code='not_granted';throw e}
  const tok=await u.getIdToken();
  const r=await fetch(CFG.claudeProxy,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tok},body:JSON.stringify(body)});
  if(r.status===429){const e=new Error('busy');e.code='rate_limited';throw e}
  if(r.status===401||r.status===403){const e=new Error('not allowed');e.code='not_granted';throw e}
  if(!r.ok){const e=new Error('failed '+r.status);e.code='failed';throw e}
  return r.json()};
 const sample=async(prompt,opts)=>{opts=opts||{};
  const content=[];for(const im of (opts.images||[]))content.push({type:'image',source:{type:'base64',media_type:im.type||'image/jpeg',data:await b64(im)}});
  content.push({type:'text',text:prompt});
  const messages=[{role:'user',content}];
  const tools=(opts.tools||[]).map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema}));
  for(let turn=0;turn<5;turn++){
   const res=await call({max_tokens:2500,messages,tools:tools.length?tools:undefined});
   const blocks=res.content||[];
   const uses=blocks.filter(b=>b.type==='tool_use');
   if(res.stop_reason==='tool_use'&&uses.length){
    messages.push({role:'assistant',content:blocks});
    const results=[];
    for(const u of uses){const t=(opts.tools||[]).find(x=>x.name===u.name);let out;try{out=t?await t.execute(u.input):'unknown tool'}catch(e){out='error'}
     results.push({type:'tool_result',tool_use_id:u.id,content:typeof out==='string'?out:JSON.stringify(out)})}
    messages.push({role:'user',content:results});continue}
   return{text:blocks.filter(b=>b.type==='text').map(b=>b.text).join(''),truncated:res.stop_reason==='max_tokens'}}
  return{text:'',truncated:true}};
 sample.json=async(prompt,opts)=>{const r=await sample(prompt,opts);const s=r.text;const i=s.indexOf('{'),j=s.lastIndexOf('}');
  if(i<0||j<i){const e=new Error('format');e.code='format';throw e}
  try{return JSON.parse(s.slice(i,j+1))}catch(x){const e=new Error('format');e.code='format';throw e}};
 sample.limits=async()=>({images:true});
 return sample}

/* ---------- sign-in helpers used by the app ---------- */
window.__auth={
 async signIn(email,pw,remember){const m=await load();await m.auth.setPersistence(m.au,remember?m.auth.browserLocalPersistence:m.auth.browserSessionPersistence);return m.auth.signInWithEmailAndPassword(m.au,email,pw)},
 async signOut(){const m=await load();return m.auth.signOut(m.au)},
 /* the owner creates a coworker without being signed out: use a second, temporary app instance */
 async createUser(email,pw){const m=await load();const a2=m.app.initializeApp(FB,'sec'+Date.now());const au2=m.auth.getAuth(a2);
  try{const c=await m.auth.createUserWithEmailAndPassword(au2,email,pw);return c.user.uid}finally{try{await m.auth.signOut(au2)}catch(e){}}},
 async sendReset(email){const m=await load();return m.auth.sendPasswordResetEmail(m.au,email)},
 async changePassword(oldPw,newPw){const m=await load();const u=m.au.currentUser;const cred=m.auth.EmailAuthProvider.credential(u.email,oldPw);await m.auth.reauthenticateWithCredential(u,cred);return m.auth.updatePassword(u,newPw)},
 async ownerClaimed(){const m=await load();try{const s=await m.fs.getDoc(m.fs.doc(m.db,'meta','owner_claimed'));return s.exists()}catch(e){return true}},
 async claimOwner(name){const m=await load();const u=m.au.currentUser;const b=m.fs.writeBatch(m.db);
  const now=new Date().toISOString();
  b.set(m.fs.doc(m.db,'users',u.uid),{id:u.uid,name,username:(u.email||'').toLowerCase(),role:'owner',active:true,created:now});
  b.set(m.fs.doc(m.db,'meta','owner_claimed'),{id:'owner_claimed',uid:u.uid,at:now});
  await b.commit();reattach()},
 reattach,
 email:()=>window.__fbUser?window.__fbUser.email:''
};

/* ---------- the object the app already knows ---------- */
window.claude={use:async name=>{
 if(name==='db'){if(!configured)return null;await load();return dbApi()}
 if(name==='assets'){if(!configured)return null;return assetsApi()}
 if(name==='sample'){if(!configured)return null;return sampleApi()}
 return null}};
if(configured)load().catch(e=>{window.__fbReady=true;window.__fbLoadError=e;if(window.__onAuth)window.__onAuth(null)});
else{window.__fbReady=true}
})();
