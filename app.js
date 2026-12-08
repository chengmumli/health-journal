/* สมุดสุขภาพ — health checkup log PWA. All data stays on this device (IndexedDB). */
'use strict';
{
const VER='1.4.0';
const NEWS={'1.4.0':'หน้าอาหารเป็นรายการอาหาร: ดูว่าอาหารแต่ละอย่างให้แคล คาร์บ โปรตีน ไขมันเท่าไร ค้นหาและกรองตามป้ายได้ เพิ่มอาหารของตัวเองพร้อมรูปได้ (เอาเป้ารายวันออกจากแถบเมนูแล้ว)','1.3.0':'ใส่รูปของแต่ละจานได้ หน้าอาหารโชว์ แคล คาร์บ โปรตีน ไขมัน ของแต่ละจาน กรอกค่าเองหรือเว้นไว้เติมทีหลังได้ (มีปุ่มคัดลอกคำถามไปถาม AI) และรายการจานของฉันพร้อมป้าย โปรตีนสูง คาร์บสูง ไขมันสูง เค็ม','1.2.0':'เมนูยา: จดยาและเวลากิน ติ๊กกินแล้วทุกวัน ดูย้อนหลัง 7 วัน และเพิ่มเตือนกินยาลงปฏิทิน iPhone ได้ วันเริ่มยาขึ้นในกราฟผลตรวจด้วย','1.1.0':'เมนูอาหาร: จดมื้ออาหาร นับแคลและโปรตีนจากตารางอาหารไทย จดน้ำและน้ำหนัก ตั้งเป้าหมายอาหาร และสรุปการกิน สัปดาห์/เดือน/ปี (นำเข้าข้อมูลอาหารจากไฟล์สำรองของสมุดใจได้)','1.0.0':'เวอร์ชันแรก: จดผลตรวจสุขภาพ เทียบครั้งก่อน กราฟแนวโน้ม เกณฑ์เตือน สำรองและนำเข้าไฟล์ (นำเข้าผลตรวจจากไฟล์สำรองของสมุดใจได้)'};
const TM=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[a,b='12:00']=s.split('T');const[y,m,d]=a.split('-').map(Number);const[h,mi]=b.split(':').map(Number);return new Date(y,m-1,d,h||0,mi||0)};
const thd=d=>`${d.getDate()} ${TM[d.getMonth()]} ${d.getFullYear()+543}`;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const $=id=>document.getElementById(id);
/* localStorage is shared with other apps on the same site, so keys carry a prefix */
const lsGet=k=>{try{return localStorage.getItem('hj-'+k)}catch(_){return null}};
const lsSet=(k,v)=>{try{localStorage.setItem('hj-'+k,v)}catch(_){}};
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)&&n>0?n:null};
const ML=['เศร้ามาก','เศร้า','เฉยๆ','ดี','สุขมาก'];
const col=m=>`var(--m${m})`;
const TMF=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const TD=['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
const TDF=['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
const hm=d=>`${pad(d.getHours())}:${pad(d.getMinutes())}`;
const face=m=>`<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${col(m)}"/><circle cx="8.5" cy="10" r="1.3" fill="#2f2236"/><circle cx="15.5" cy="10" r="1.3" fill="#2f2236"/><path d="M7.5 15.5Q12 ${15.5+m*1.8} 16.5 15.5" stroke="#2f2236" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>`;
const clampM=v=>Math.max(-2,Math.min(2,Math.round(v)));
const E=[];/* no feelings journal in this app */
let TODAY=new Date();
const avg=a=>a.reduce((s,e)=>s+e.m,0)/a.length;
const thumbs=e=>e.p&&e.p.length?`<div class="thumbs">${e.p.slice(0,3).map((src,i)=>`<img src="${esc(src)}" data-ph="${esc(e.id)}:${i}" alt="">`).join('')}${e.p.length>3?`<span>+${e.p.length-3}</span>`:''}</div>`:'';
const byDay=()=>({});

/* ---------- storage (IndexedDB) ---------- */
const DB={
  db:null,
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('sukkhaphap',3);r.onupgradeneeded=()=>{const db=r.result,has=n=>db.objectStoreNames.contains(n);
    if(!has('labs'))db.createObjectStore('labs',{keyPath:'id'});if(!has('meta'))db.createObjectStore('meta');if(!has('meals'))db.createObjectStore('meals',{keyPath:'id'});if(!has('days'))db.createObjectStore('days',{keyPath:'k'});if(!has('meds'))db.createObjectStore('meds',{keyPath:'id'});if(!has('doses'))db.createObjectStore('doses',{keyPath:'k'})};r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
  tx(store,mode,fn){return new Promise((res,rej)=>{const t=this.db.transaction(store,mode),s=t.objectStore(store);const out=fn(s);t.oncomplete=()=>res(out&&out.result);t.onerror=()=>rej(t.error)})},
  allOf(st){return this.tx(st,'readonly',s=>s.getAll())},
  putIn(st,a){return this.tx(st,'readwrite',s=>{a.forEach(e=>s.put(e))})},
  delIn(st,id){return this.tx(st,'readwrite',s=>{s.delete(id)})},
  getMeta(k){return this.tx('meta','readonly',s=>s.get(k))},
  setMeta(k,v){return this.tx('meta','readwrite',s=>{v==null?s.delete(k):s.put(v,k)})}
};
let curScr='labs',dTimer;
function saveDraftSoon(){clearTimeout(dTimer);dTimer=setTimeout(flushDraft,400)}
function flushDraft(){clearTimeout(dTimer);
  if(curScr==='meal'){mdraft=mEmpty()||(mcur.id&&JSON.stringify(mState())===mOrig)?null:mState();DB.setMeta('mdraft',mdraft).catch(()=>{});return}
  if(curScr!=='lab')return;
  ldraft=lEmpty()&&!lcur.id||(lcur.id&&JSON.stringify(lState())===lOrig)?null:lState();DB.setMeta('ldraft',ldraft).catch(()=>{})}
/* ---------- checkups ---------- */
/* preset lab items: key, name, Thai hint, unit, default high limit, default low limit (general adult values, editable in-app) */
const LABP=[['egfr','eGFR','การทำงานของไต','mL/min',null,60],['cr','Creatinine','ค่าไต','mg/dL',1.2,null],['bun','BUN','ของเสียในเลือด','mg/dL',20,null],
  ['a1c','HbA1c','น้ำตาลสะสม','%',6.5,null],['fbs','FBS','น้ำตาลอดอาหาร','mg/dL',100,null],
  ['ldl','LDL','ไขมันเลว','mg/dL',100,null],['hdl','HDL','ไขมันดี','mg/dL',null,40],['tg','Triglyceride','ไตรกลีเซอไรด์','mg/dL',150,null],['chol','Cholesterol','คอเลสเตอรอลรวม','mg/dL',200,null],
  ['ua','Uric acid','กรดยูริก','mg/dL',7,null],['sbp','ความดันตัวบน','','mmHg',140,null],['dbp','ความดันตัวล่าง','','mmHg',90,null]];
let L=[],LDEF={cu:[],th:{}},ldraft=null,lOrig='',lDelArmed=false,labWho=null,labItem=null,lcur={id:null,v:{}};
const fv=x=>String(Math.round(x*100)/100);
function labDefs(){return[...LABP.map(p=>({k:p[0],n:p[1],h:p[2],u:p[3],hi:p[4],lo:p[5]})),...(LDEF.cu||[]).map(c=>({k:c.k,n:c.n,h:'',u:c.u||'',hi:null,lo:null,my:1}))]}
const labDef=k=>labDefs().find(d=>d.k===k);
function thr(k){const o=(LDEF.th||{})[k];if(o)return{hi:o.hi==null?null:+o.hi,lo:o.lo==null?null:+o.lo};const d=labDef(k)||{};return{hi:d.hi==null?null:d.hi,lo:d.lo==null?null:d.lo}}
function flagOf(k,x){const t=thr(k);return t.hi!=null&&x>t.hi?'hi':t.lo!=null&&x<t.lo?'lo':''}
const flagTxt=(k,f,long)=>{const t=thr(k);return f==='hi'?`${long?'เกินเกณฑ์ที่ตั้งไว้':'เกิน'} ${fv(t.hi)}`:f==='lo'?`${long?'ต่ำกว่าเกณฑ์ที่ตั้งไว้':'ต่ำกว่า'} ${fv(t.lo)}`:''};
const thrTxt=k=>{const t=thr(k);return[t.lo!=null?`ไม่ต่ำกว่า ${fv(t.lo)}`:'',t.hi!=null?`ไม่เกิน ${fv(t.hi)}`:''].filter(Boolean).join(' · ')};
const labSort=(a,b)=>a.d<b.d?-1:a.d>b.d?1:(a.c||0)-(b.c||0);
const labWhos=()=>{const c={};for(const r of L)c[r.w||'']=(c[r.w||'']||0)+1;return Object.keys(c).sort((a,b)=>c[b]-c[a]||(a<b?-1:1))};
const whoLbl=w=>w||'ไม่ระบุชื่อ';
function labsOf(w){return L.filter(r=>(r.w||'')===(w||'')).sort(labSort)}
/* value of item k before record r (same person) */
function prevOf(r,k){const list=labsOf(r.w).filter(x=>x.id!==r.id&&labSort(x,r)<0&&x.v[k]!=null);return list.length?list[list.length-1]:null}
const diffTxt=(x,p)=>{const d=Math.round((x-p)*100)/100;return d>0?`↑ ${fv(d)}`:d<0?`↓ ${fv(-d)}`:'เท่าเดิม'};
function fixWho(){const ws=labWhos();if(!ws.includes(labWho||''))labWho=ws.length?(L.slice().sort(labSort).pop().w||''):null;return ws}
/* list screen */
function renderLabs(){
  const ws=fixWho(),rs=labWho===null?[]:labsOf(labWho),last=rs[rs.length-1];
  $('lSub').textContent=L.length?`ตรวจ ${rs.length} ครั้ง${last?` · ล่าสุด ${thd(parse(last.d))}`:''}`:'จดผลเลือดและค่าตรวจ เทียบกับครั้งก่อน';
  $('lWho').hidden=ws.length<2;$('lWho').innerHTML=ws.map(w=>`<button class="chip ${w===labWho?'on':''}" data-lwho="${esc(w)}">${esc(whoLbl(w))}</button>`).join('');
  const ml=medLink();
  if(!rs.length){$('labs').innerHTML=ml+`<div class="empty">ยังไม่มีผลตรวจ<br>กด + เพื่อจดผลตรวจครั้งแรก<br><small>เคยจดไว้ในสมุดใจ? ไปที่ อื่นๆ › นำเข้าไฟล์สำรอง</small></div>`;return}
  const rows=labDefs().map(d=>{const has=rs.filter(r=>r.v[d.k]!=null);if(!has.length)return'';const r=has[has.length-1],x=r.v[d.k],p=has.length>1?has[has.length-2].v[d.k]:null,f=flagOf(d.k,x);
    return`<div class="lr" data-li="${esc(d.k)}"><div><b>${esc(d.n)}</b>${d.h?` <small>${esc(d.h)}</small>`:''}<small class="ln">${thd(parse(r.d))}${p!=null?` · ครั้งก่อน ${fv(p)} · ${diffTxt(x,p)}`:''}${f?` · <em class="lf">${flagTxt(d.k,f)}</em>`:''}</small></div><span class="lv ${f?'lf':''}">${fv(x)} <small>${esc(d.u)}</small></span></div>`}).join('');
  $('labs').innerHTML=ml+`<div class="card"><h2>ค่าล่าสุด</h2><p class="sub">แตะรายการเพื่อดูแนวโน้มและตั้งเกณฑ์เตือน</p>${rows}</div><div class="day"><span><b>ครั้งที่ตรวจ</b></span><span>${rs.length} ครั้ง</span></div>`+rs.slice().reverse().map(labHTML).join('')+`<button class="copy" id="lCopy">คัดลอกผลตรวจ ไปให้ AI ช่วยดู</button><pre class="out" id="lOut" hidden></pre>`;
}
function labHTML(r){const defs=labDefs().filter(d=>r.v[d.k]!=null),nf=defs.filter(d=>flagOf(d.k,r.v[d.k])).length;
  return`<div class="lab" data-lab="${esc(r.id)}"><div class="mh"><b>${thd(parse(r.d))}</b><span>${nf?`<em class="lf">นอกเกณฑ์ ${nf}</em>`:''}</span></div><p>${defs.map(d=>{const f=flagOf(d.k,r.v[d.k]);return`<span class="${f?'lf':''}">${esc(d.n)} ${fv(r.v[d.k])}</span>`}).join(' · ')}</p>${r.s?`<p class="sub" style="margin:4px 0 0;white-space:pre-wrap">${esc(r.s)}</p>`:''}</div>`}
/* one item: trend + limits */
function renderLabItem(){const d=labDef(labItem);if(!d){show('labs');return}
  const rs=labsOf(labWho).filter(r=>r.v[d.k]!=null),t=thr(d.k);
  $('liTitle').textContent=d.n;$('liSub').textContent=[d.h,d.u,labWhos().length>1?whoLbl(labWho):''].filter(Boolean).join(' · ');
  $('liHi').value=t.hi!=null?fv(t.hi):'';$('liLo').value=t.lo!=null?fv(t.lo):'';$('liUnit').textContent=d.u;
  $('liFig').innerHTML=rs.length?labChart(rs,d.k,t):'<p class="sub">ยังไม่มีค่านี้</p>';
  $('liList').innerHTML=rs.slice().reverse().map((r,i,a)=>{const x=r.v[d.k],p=a[i+1]?a[i+1].v[d.k]:null,f=flagOf(d.k,x);
    return`<div class="fl"><span>${thd(parse(r.d))}${p!=null?` <small class="sub">${diffTxt(x,p)}</small>`:''}</span><b class="${f?'lf':''}">${fv(x)}${f?' !':''}</b></div>`}).join('');
}
function labChart(rs,k,t){const W=320,H=150,P=[28,14,22,12];const vs=rs.map(r=>r.v[k]),lines=[t.hi,t.lo].filter(v=>v!=null);
  let mn=Math.min(...vs,...lines),mx=Math.max(...vs,...lines);if(mn===mx){mn-=1;mx+=1}const pd=(mx-mn)*.15;mn-=pd;mx+=pd;
  const X=i=>rs.length<2?(P[0]+W-P[1])/2:P[0]+i*(W-P[0]-P[1])/(rs.length-1),Y=v=>P[3]+(mx-v)/(mx-mn)*(H-P[2]-P[3]);
  let s=lines.map(v=>`<line x1="${P[0]}" x2="${W-P[1]}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d9603b" stroke-dasharray="4 4" stroke-width="1.2" opacity=".7"/><text x="2" y="${Y(v)+4}" font-size="10" fill="#d9603b">${fv(v)}</text>`).join('');
  for(const m of MD){if(!m.st||rs.length<2)continue;const i=rs.findIndex(r=>r.d>=m.st);if(i<1)continue;const x=(X(i-1)+X(i))/2;
    s+=`<line x1="${x}" x2="${x}" y1="${P[3]}" y2="${H-P[2]}" stroke="var(--soft)" stroke-dasharray="2 3" stroke-width="1"/><text x="${x+3}" y="${P[3]+8}" font-size="9" fill="var(--soft)">เริ่ม ${esc(m.n.slice(0,14))}</text>`}
  if(rs.length>1)s+=`<polyline fill="none" stroke="var(--plum)" stroke-width="2" points="${vs.map((v,i)=>`${X(i)},${Y(v)}`).join(' ')}"/>`;
  s+=vs.map((v,i)=>{const f=flagOf(k,v);return`<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="${f?'#d9603b':'var(--plum)'}"/>${rs.length<=8||i===rs.length-1||i===0?`<text x="${X(i)}" y="${Y(v)-8}" font-size="11" text-anchor="middle" fill="var(--ink)">${fv(v)}</text>`:''}`}).join('');
  const dl=i=>{const d=parse(rs[i].d);return`${d.getDate()} ${TM[d.getMonth()]} ${String(d.getFullYear()+543).slice(2)}`};
  s+=`<text x="${X(0)}" y="${H-4}" font-size="10" fill="var(--soft)" text-anchor="${rs.length<2?'middle':'start'}">${dl(0)}</text>`+(rs.length>1?`<text x="${X(rs.length-1)}" y="${H-4}" font-size="10" fill="var(--soft)" text-anchor="end">${dl(rs.length-1)}</text>`:'');
  return`<svg viewBox="0 0 ${W} ${H}" class="lchart">${s}</svg>`}
function saveThr(){const k=labItem;if(!k)return;const rd=id=>{const v=$(id).value.trim();return v?num(v):null};
  const hi=rd('liHi'),lo=rd('liLo');if($('liHi').value.trim()&&hi==null||$('liLo').value.trim()&&lo==null){toast('ใส่เป็นตัวเลขนะ');return}
  LDEF.th=Object.assign({},LDEF.th,{[k]:{hi,lo}});LDEF.u=Date.now();DB.setMeta('labdef',LDEF).catch(()=>{});renderLabItem();renderLabs();toast('ตั้งเกณฑ์แล้ว')}
$('liHi').addEventListener('change',saveThr);$('liLo').addEventListener('change',saveThr);
/* checkup form */
function lState(){return{id:lcur.id,d:$('l-date').value,w:$('l-who').value,v:Object.assign({},lcur.v),s:$('l-note').value}}
function lEmpty(){return!Object.keys(lcur.v).length&&!$('l-note').value.trim()}
function renderLabForm(){
  const w=$('l-who').value.trim(),dv=$('l-date').value,ws=labWhos().filter(Boolean);
  $('lNames').innerHTML=ws.map(n=>`<button class="chip ${n===w?'on':''}" data-lname="${esc(n)}">${esc(n)}</button>`).join('');
  $('lToday').classList.toggle('on',dv===ymd(new Date()));
  const ex=L.find(x=>x.id===lcur.id),me={id:lcur.id||'~',w,d:dv||'9999',c:ex&&ex.d===dv?ex.c||0:Infinity};
  $('lRows').innerHTML=labDefs().map(d=>{const x=lcur.v[d.k],p=prevOf(me,d.k),f=x!=null?flagOf(d.k,x):'';
    return`<div class="lrow"><label for="lv-${esc(d.k)}"><b>${esc(d.n)}</b>${d.h?` <small>${esc(d.h)}</small>`:''}<small class="ln">${p?`ครั้งก่อน ${fv(p.v[d.k])} (${thd(parse(p.d))})`:''}${p&&thrTxt(d.k)?' · ':''}${thrTxt(d.k)?'เกณฑ์ '+thrTxt(d.k):''}</small></label><input id="lv-${esc(d.k)}" data-lv="${esc(d.k)}" class="${f?'lf':''}" inputmode="decimal" autocomplete="off" value="${x!=null?fv(x):''}" placeholder="—"><span>${esc(d.u)}</span></div>`}).join('');
}
function fillLab(st,isEdit){lcur={id:st.id,v:Object.assign({},st.v||{})};$('l-date').value=st.d||ymd(new Date());$('l-who').value=st.w||'';$('l-note').value=st.s||'';$('lcn').value='';$('lcu').value='';
  $('labTitle').textContent=isEdit?'แก้ผลตรวจ':'ผลตรวจใหม่';$('ldel').hidden=!isEdit;armLDel(false)}
function openLab(r){
  if(r)fillLab(r,true);else fillLab({id:null,w:labWho||''},false);
  lOrig=JSON.stringify(lState());
  if(ldraft&&ldraft.id===(r?r.id:null))fillLab(ldraft,!!r);
  show('lab');renderLabForm();
}
$('lRows').addEventListener('input',e=>{const i=e.target.closest('[data-lv]');if(!i)return;const k=i.dataset.lv,v=i.value.trim(),n=v?parseFloat(v.replace(',','.')):null;
  if(n!=null&&isFinite(n)&&n>=0)lcur.v[k]=n;else delete lcur.v[k];i.classList.toggle('lf',lcur.v[k]!=null&&!!flagOf(k,lcur.v[k]));saveDraftSoon()});
$('l-who').addEventListener('input',()=>{renderLabForm();saveDraftSoon()});
$('l-date').addEventListener('input',()=>{renderLabForm();saveDraftSoon()});
$('l-note').addEventListener('input',saveDraftSoon);
function addLabItem(){const n=$('lcn').value.trim();if(!n){$('lcn').focus();return}
  if(labDefs().some(d=>d.n.toLowerCase()===n.toLowerCase())){toast('มีรายการนี้แล้ว');return}
  LDEF.cu=[...(LDEF.cu||[]),{k:'c'+newId(),n,u:$('lcu').value.trim()}];LDEF.u=Date.now();DB.setMeta('labdef',LDEF).catch(()=>{});
  $('lcn').value='';$('lcu').value='';renderLabForm();toast(`เพิ่ม ${n} แล้ว ครั้งหน้าจะมีให้กรอกเลย`)}
async function saveLab(){
  const d=$('l-date').value;if(!d){toast('ใส่วันที่ตรวจก่อนนะ');return}
  const bad=[...document.querySelectorAll('[data-lv]')].find(i=>i.value.trim()&&lcur.v[i.dataset.lv]==null);if(bad){toast('ใส่ค่าเป็นตัวเลขนะ');bad.focus();return}
  if(!Object.keys(lcur.v).length){toast('ใส่ค่าที่ตรวจอย่างน้อย 1 ค่านะ');return}
  const now=Date.now(),data={d,w:$('l-who').value.trim(),v:Object.assign({},lcur.v),s:$('l-note').value,u:now};
  let r=L.find(x=>x.id===lcur.id);const wasEdit=!!r;
  if(r)Object.assign(r,data);else{r=Object.assign({id:lcur.id||newId(),c:now},data);L.push(r)}
  try{await DB.putIn('labs',[r])}catch(_){toast('บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม');return}
  ldraft=null;DB.setMeta('ldraft',null).catch(()=>{});curScr='saved';labWho=r.w;
  const nf=Object.keys(r.v).filter(k=>flagOf(k,r.v[k])).length;
  renderAll();show('labs');toast(`${wasEdit?'แก้แล้ว':'บันทึกผลตรวจแล้ว'}${nf?` · นอกเกณฑ์ ${nf} ค่า`:''}`);
}
function armLDel(on){lDelArmed=on;const b=$('ldel');b.classList.toggle('sure',on);b.textContent=on?'แตะอีกครั้งเพื่อยืนยันลบ':'ลบผลตรวจนี้'}
async function delLab(){if(!lDelArmed){armLDel(true);return}
  const id=lcur.id;L=L.filter(x=>x.id!==id);await DB.delIn('labs',id).catch(()=>{});
  ldraft=null;DB.setMeta('ldraft',null).catch(()=>{});curScr='saved';renderAll();show('labs');toast('ลบแล้ว')}
function labClick(T){
  const lw=T.closest('[data-lwho]');if(lw){labWho=lw.dataset.lwho;renderLabs();return true}
  const li=T.closest('[data-li]');if(li){labItem=li.dataset.li;show('labi');return true}
  const lb=T.closest('[data-lab]');if(lb){const r=L.find(x=>x.id===lb.dataset.lab);if(r)openLab(r);return true}
  const ln=T.closest('[data-lname]');if(ln){$('l-who').value=$('l-who').value.trim()===ln.dataset.lname?'':ln.dataset.lname;renderLabForm();saveDraftSoon();return true}
  if(T.closest('#lToday')){$('l-date').value=ymd(new Date());renderLabForm();saveDraftSoon();return true}
  if(T.closest('#lAdd')){addLabItem();return true}
  if(T.closest('#ldel')){delLab();return true}
  return false;
}

function labText(rs){let t=`ผลตรวจสุขภาพ${rs[0]&&rs[0].w?`ของ ${rs[0].w}`:''} (${rs.length} ครั้ง)\nช่วยสรุปว่าค่าไหนดีขึ้นหรือแย่ลง ค่าไหนเกินเกณฑ์ และมีอะไรที่ควรถามหมอครั้งหน้า\n`;
  for(const r of rs){t+=`\n[ตรวจวันที่ ${thd(parse(r.d))}]\n`;
    for(const d of labDefs())if(r.v[d.k]!=null){const x=r.v[d.k],p=prevOf(r,d.k),f=flagOf(d.k,x);
      t+=`- ${d.n}${d.h?` (${d.h})`:''}: ${fv(x)} ${d.u}${p?` · ครั้งก่อน ${fv(p.v[d.k])}`:''}${f?` · ${flagTxt(d.k,f,1)}`:''}\n`}
    if(r.s)t+=`โน้ต: ${r.s.replace(/\n/g,' ')}\n`}
  return t}
async function copyText(t){
  try{await navigator.clipboard.writeText(t);return true}catch(_){}
  try{const ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.focus();ta.select();const ok=document.execCommand('copy');ta.remove();return ok}catch(_){return false}
}
async function copyLabs(){const t=labText(labsOf(labWho)),o=$('lOut');o.textContent=t;o.hidden=false;
  toast(await copyText(t)?'คัดลอกแล้ว ไปวางในแอป AI ได้เลย':'คัดลอกไม่ได้ กดค้างที่ข้อความด้านล่างเพื่อคัดลอกเอง')}

/* ---------- food: meals, water, weight, goal (from สมุดใจ) ---------- */
const phArr=()=>mcur.p;
function renderPhotos(){$('mPhotos').innerHTML=phArr().map((src,i)=>`<div class="ph"><img src="${esc(src)}" data-crop="${i}" alt=""><button data-rmph="${i}" aria-label="ลบรูป">×</button></div>`).join('')+`<button class="addph" id="addph"><b>+</b>เพิ่มรูป</button>`}
/* photos: load scaled, crop, store as ~1280px JPEG */
function loadScaled(srcOrFile,max){return new Promise(res=>{const isFile=typeof srcOrFile!=='string',url=isFile?URL.createObjectURL(srcOrFile):srcOrFile,im=new Image();
  im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);if(isFile)URL.revokeObjectURL(url);res(c.toDataURL('image/jpeg',.88))};
  im.onerror=()=>{if(isFile)URL.revokeObjectURL(url);res(null)};im.src=url})}
function cropImage(src){return new Promise(done=>{
  const R=[['อิสระ',0],['1:1',1],['4:3',4/3],['3:4',3/4]];
  const ov=document.createElement('div');ov.className='crop';
  ov.innerHTML=`<div class="cbar"><button class="ghost" data-c="cancel">ยกเลิก</button><b>ครอปรูป</b><button class="cok" data-c="ok">ใช้รูปนี้</button></div>
    <div class="stage"><img alt=""><div class="cbox"><span class="g1"></span><span class="g2"></span><i data-k="nw"></i><i data-k="ne"></i><i data-k="sw"></i><i data-k="se"></i></div></div>
    <div class="ctools">${R.map((x,i)=>`<button class="chip ${i?'':'on'}" data-r="${i}">${x[0]}</button>`).join('')}<button class="chip" data-c="rot">หมุน ↻</button><button class="chip" data-c="full">ไม่ครอป</button></div>`;
  $('app').appendChild(ov);
  const stage=ov.querySelector('.stage'),img=ov.querySelector('img'),box=ov.querySelector('.cbox');
  let ratio=0,k=1,dw=0,dh=0,ox=0,oy=0,rect={x:0,y:0,w:0,h:0},drag=null;
  const draw=()=>{box.style.left=ox+rect.x+'px';box.style.top=oy+rect.y+'px';box.style.width=rect.w+'px';box.style.height=rect.h+'px'};
  const setRatio=r=>{ratio=r;if(!r){rect={x:0,y:0,w:dw,h:dh}}else{let w=dw,h=w/r;if(h>dh){h=dh;w=h*r}rect={x:(dw-w)/2,y:(dh-h)/2,w,h}}draw()};
  const layout=()=>{const sw=stage.clientWidth,sh=stage.clientHeight;k=Math.min(sw/img.naturalWidth,sh/img.naturalHeight);dw=img.naturalWidth*k;dh=img.naturalHeight*k;ox=(sw-dw)/2;oy=(sh-dh)/2;
    Object.assign(img.style,{left:ox+'px',top:oy+'px',width:dw+'px',height:dh+'px'});setRatio(ratio)};
  img.onload=layout;img.src=src;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  box.addEventListener('pointerdown',e=>{e.preventDefault();drag={k:e.target.dataset.k||'move',px:e.clientX,py:e.clientY,r:Object.assign({},rect)};box.setPointerCapture(e.pointerId)});
  box.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.px,dy=e.clientY-drag.py,r=drag.r,K=drag.k;
    if(K==='move'){rect.x=clamp(r.x+dx,0,dw-r.w);rect.y=clamp(r.y+dy,0,dh-r.h);draw();return}
    const ax=K.includes('w')?r.x+r.w:r.x,ay=K.includes('n')?r.y+r.h:r.y;
    const px=clamp((K.includes('w')?r.x:r.x+r.w)+dx,0,dw),py=clamp((K.includes('n')?r.y:r.y+r.h)+dy,0,dh);
    let w=Math.max(40,Math.abs(px-ax)),h=Math.max(40,Math.abs(py-ay));
    if(ratio){if(w/h>ratio)w=h*ratio;else h=w/ratio}
    const W=K.includes('w')?ax:dw-ax,H=K.includes('n')?ay:dh-ay;if(w>W){w=W;if(ratio)h=w/ratio}if(h>H){h=H;if(ratio)w=h*ratio}
    rect={x:K.includes('w')?ax-w:ax,y:K.includes('n')?ay-h:ay,w,h};draw()});
  const end=()=>{drag=null};box.addEventListener('pointerup',end);box.addEventListener('pointercancel',end);
  const out=(sx,sy,sw,sh)=>{const s=Math.min(1,1280/Math.max(sw,sh)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*s));c.height=Math.max(1,Math.round(sh*s));c.getContext('2d').drawImage(img,sx,sy,sw,sh,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)};
  const finish=v=>{ro.disconnect();ov.remove();done(v)};
  const ro=new ResizeObserver(()=>{if(img.naturalWidth)layout()});ro.observe(stage);
  ov.addEventListener('click',e=>{const t=e.target.closest('[data-c],[data-r]');if(!t)return;e.stopPropagation();
    if(t.dataset.r!==undefined){ov.querySelectorAll('[data-r]').forEach(b=>b.classList.toggle('on',b===t));setRatio(R[+t.dataset.r][1]);return}
    const c=t.dataset.c;
    if(c==='cancel')finish(null);
    else if(c==='full')finish(out(0,0,img.naturalWidth,img.naturalHeight));
    else if(c==='ok')finish(out(rect.x/k,rect.y/k,rect.w/k,rect.h/k));
    else if(c==='rot'){const cv=document.createElement('canvas');cv.width=img.naturalHeight;cv.height=img.naturalWidth;const g=cv.getContext('2d');g.translate(cv.width,0);g.rotate(Math.PI/2);g.drawImage(img,0,0);img.src=cv.toDataURL('image/jpeg',.9)}
  });
})}
$('f-file').addEventListener('change',async ev=>{const fs=[...ev.target.files];ev.target.value='';if(!fs.length)return;
  for(const f of fs){const src=await loadScaled(f,2400);if(!src){toast('เปิดรูปนี้ไม่ได้');continue}const d=await cropImage(src);if(d){phArr().push(d);renderPhotos();saveDraftSoon()}}});
const FD=(window.FOODS||[]).map(r=>({n:r[0],u:r[1],k:r[2],p:r[3],c:r[4],f:r[5],na:r[6],sg:r[7],tg:r[8]||'',al:r[9]||''}));
const TIPS=window.FOOD_TIPS||{};
const NK=['k','p','c','f','na','sg'];
const MK=[['b','เช้า'],['l','กลางวัน'],['d','เย็น'],['s','ของว่าง'],['k','เครื่องดื่ม']];
const MKL=Object.fromEntries(MK);
const AFX=['อิ่มพอดี','อิ่มมาก','ยังหิว','หิวเร็ว','ท้องอืด','ง่วง','มีแรง','รู้สึกผิด'];
const ACT=[['แทบไม่ออกกำลัง',1.2],['ออกกำลัง 2–4 วัน/สัปดาห์',1.4],['ออกกำลัง 5 วันขึ้นไป',1.55]];
let M=[],DAYS={},GIN=null,GOAL=null,MYF=[],mdraft=null,mOrig='',fSel=ymd(TODAY);
const fmt=n=>Math.round(n).toLocaleString('en-US');
const fmt1=n=>(Math.round(n*10)/10).toString();
const L1=ml=>(ml/1000).toFixed(1);
const qtxt=q=>{const w=Math.floor(q),h=q-w>=.5;return w?`${w}${h?'½':''}`:'½'};
const tot=items=>{const t={k:0,p:0,c:0,f:0,na:0,sg:0};for(const i of items||[])for(const x of NK)t[x]+=(+i[x]||0)*(+i.q||1);return t};
const mealsOn=k=>M.filter(m=>m.d.startsWith(k)).sort((a,b)=>a.d<b.d?-1:1);
const dayTot=k=>tot(mealsOn(k).flatMap(m=>m.it));
const moodLbl=v=>ML[clampM(v)+2];

function calcGoal(g){
  if(!g||!g.w||!g.h||!g.age)return null;
  const bmr=10*g.w+6.25*g.h-5*g.age+(g.sex==='f'?-161:5),tdee=bmr*(g.act||1.4);
  const lose=g.t&&g.t<g.w,def=lose?450:0,floor=g.sex==='f'?1200:1500;
  let k=Math.round((tdee-def)/25)*25;const low=k<floor;k=Math.max(k,floor);if(g.k)k=g.k;
  const p=g.p||Math.round(1.75*g.w/5)*5,f=Math.round(k*.27/9),c=Math.max(0,Math.round((k-p*4-f*9)/4));
  const wt=Math.max(1500,Math.round(g.w*30/250)*250),wtHi=Math.round(g.w*35/50)*50;
  const weeks=lose?(g.w-g.t)*7700/(def*7):0;
  return{bmr,tdee,k,p,f,c,fib:Math.round(14*k/1000),sg:24,na:2000,wt,wtHi,low,lose,weeks,t:g.t};
}
const tgt=k=>{if(!GOAL)return null;const r=DAYS[k]&&DAYS[k].run;return Object.assign({},GOAL,r?{k:GOAL.k+100,c:GOAL.c+25,wt:GOAL.wt+500}:{})};
const goodDay=(t,g)=>g&&t.k<=g.k+100&&t.p>=g.p*.9;
function saveDay(k,patch){lsSet('daysDirty','1');const d=Object.assign({k},DAYS[k],patch,{u:Date.now()});DAYS[k]=d;DB.putIn('days',[d]).catch(()=>toast('บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม'))}

/* food day screen */
function bar(v,max,limit){const pc=max?Math.min(100,v/max*100):0;return`<div class="bar"><i class="${limit&&v>max?'over':''}" style="width:${pc}%"></i></div>`}
function nutCell(lbl,v,max,unit,limit){return`<div>${lbl} <b>${fmt(v)}</b>${max?` <small>/ ${fmt(max)} ${unit}</small>`:` <small>${unit}</small>`}${max?bar(v,max,limit):''}</div>`}
/* per-dish nutrients: tags + small line */
function dishTags(x){if(!x.k)return[];const t=[];if(x.p*4/x.k>=.3&&x.p>=5)t.push(['โปรตีนสูง',1]);if(x.c*4/x.k>=.55)t.push(['คาร์บสูง',0]);if(x.f*9/x.k>=.4)t.push(['ไขมันสูง',0]);if(x.na>=800)t.push(['เค็ม',0]);if(x.sg>=8)t.push(['หวาน',0]);return t}
const myPh=n=>{const f=MYF.find(x=>x.n===n);return f&&f.ph||''};
const dthumb=(n,cls='dth')=>{const p=myPh(n);return p?`<img class="${cls}" src="${esc(p)}" alt="">`:''};
const tagHTML=x=>dishTags(x).map(([l,g])=>`<em class="dtag ${g?'good':''}">${l}</em>`).join('');
const nutLine=(x,q=1)=>x.k?`คาร์บ ${fmt(x.c*q)} · โปรตีน ${fmt(x.p*q)} · ไขมัน ${fmt(x.f*q)} g${x.na?` · โซเดียม ${fmt(x.na*q)}`:''}`:'ยังไม่มีค่า แตะเพื่อเติม';
function mealHTML(m){
  const t=tot(m.it),d=parse(m.d);
  const items=m.it.map(i=>`<li class="dli">${dthumb(i.n,'dth sm')}<span><b>${esc(i.n)}</b> ${i.q!==1?'×'+qtxt(i.q):''}<small class="${i.k?'':'lf'}">${nutLine(i,i.q)}</small>${tagHTML(i)}</span><span>${i.k?fmt(i.k*i.q):'—'}</span></li>`).join('');
  const af=m.m!==null&&m.m!==undefined||m.fx&&m.fx.length?`<div class="after">${m.m!==null&&m.m!==undefined?face(m.m):''}<span>หลังกิน: ${esc([m.m!==null&&m.m!==undefined?ML[m.m+2]:'',...(m.fx||[])].filter(Boolean).join(' · '))}</span></div>`:`<div class="after ask">+ หลังกินรู้สึกยังไง</div>`;
  return`<div class="meal" data-meal="${esc(m.id)}"><div class="mh"><b>${hm(d)} · ${MKL[m.k]||'มื้อ'}</b><span>${fmt(t.k)} kcal</span></div><ul>${items}</ul>${m.s?`<p class="sub" style="margin:4px 0 0;white-space:pre-wrap">${esc(m.s)}</p>`:''}${thumbs(m)}${af}</div>`;
}
function renderFood(){
  const k=fSel,sd=parse(k),g=tgt(k),t=dayTot(k),day=DAYS[k]||{},ms=mealsOn(k);
  const diff=Math.round((new Date(TODAY.getFullYear(),TODAY.getMonth(),TODAY.getDate())-sd)/864e5);
  $('fdLbl').textContent=`${diff===0?'วันนี้':diff===1?'เมื่อวาน':'วัน'+TDF[sd.getDay()]} ${thd(sd)}`;
  $('fGoalLbl').textContent=GOAL?`เป้า ${fmt(GOAL.k)} kcal · โปรตีน ${GOAL.p} g`:'ยังไม่ได้ตั้งเป้า';
  $('runDay').classList.toggle('on',!!day.run);
  let h;
  if(g){const left=g.k-t.k;
    h=`<div class="big"><b>${fmt(t.k)}</b><span>/ ${fmt(g.k)} kcal · ${left>=0?`เหลือ ${fmt(left)}`:`เกิน ${fmt(-left)}`}</span></div>${bar(t.k,g.k,true)}
    <div class="nut">${nutCell('โปรตีน',t.p,g.p,'g')}${nutCell('คาร์บ',t.c,g.c,'g',true)}${nutCell('ไขมัน',t.f,g.f,'g',true)}${nutCell('น้ำตาลที่เติม',t.sg,g.sg,'g',true)}${nutCell('โซเดียม',t.na,g.na,'mg',true)}</div>`;
    const warn=[];if(t.na>g.na)warn.push('โซเดียมเกินวันนี้ พรุ่งนี้เช้าหน้าอาจบวมและน้ำหนักขึ้นได้ ไม่ใช่ไขมัน ดื่มน้ำให้ถึงเป้าช่วยได้');
    if(t.sg>g.sg)warn.push('น้ำตาลที่เติมเกิน 6 ช้อนชาแล้ว');
    if(ms.length&&diff>0&&t.k<1200)warn.push('แคลวันนี้น้อยมาก ถ้าจดครบแล้ว อย่ากินต่ำกว่า 1,500 kcal นะ');
    h+=warn.map(w=>`<div class="tip">${w}</div>`).join('');
  }else h=`<div class="big"><b>${fmt(t.k)}</b><span>kcal · โปรตีน ${fmt(t.p)} g</span></div><button class="btn light" data-go="goal">ตั้งเป้าหมายตามคู่มือ</button>`;
  $('fTotals').innerHTML=h;
  const wt=day.wt||0,goalWt=g?g.wt:2000,n=Math.min(20,Math.max(Math.ceil(goalWt/250),wt/250+1));
  $('wtrLbl').textContent=`${L1(wt)} / ${L1(goalWt)} L`;
  $('cups').innerHTML=Array.from({length:n},(_,i)=>`<button data-cup="${i}" class="${i<wt/250?'on':''}" aria-label="แก้วที่ ${i+1}"></button>`).join('');
  if(document.activeElement!==$('wIn'))$('wIn').value=day.w?fmt1(day.w):'';
  const ws=[];for(let i=0;i<7;i++){const d=parse(k);d.setDate(d.getDate()-i);const x=DAYS[ymd(d)];if(x&&x.w)ws.push(x.w)}
  const yd=parse(k);yd.setDate(yd.getDate()-1);const yt=dayTot(ymd(yd));
  $('wAvg').textContent=(ws.length?`เฉลี่ย 7 วัน ${fmt1(ws.reduce((a,b)=>a+b,0)/ws.length)} กก. (ชั่ง ${ws.length} วัน) ดูค่าเฉลี่ยรายสัปดาห์ ไม่ดูเลขวันเดียว`:'ชั่งตอนเช้าหลังเข้าห้องน้ำ ก่อนกินดื่ม')+(yt.na>2000?' · เมื่อวานกินเค็ม น้ำหนักขึ้นวันนี้เป็นเรื่องปกติ':'');
  $('fCount').textContent=ms.length?`${ms.length} มื้อ`:'';
  $('meals').innerHTML=ms.length?ms.map(mealHTML).join(''):`<div class="empty">ยังไม่ได้จดมื้อของวันนี้ กด + เพื่อจดได้เลย</div>`;
  renderDishes();
}
$('wIn').addEventListener('change',()=>{const v=$('wIn').value.trim(),n=num(v);if(v&&(!n||n<20||n>300)){toast('ใส่น้ำหนักเป็นตัวเลข เช่น 68.5');return}saveDay(fSel,{w:n});renderFood();if(n)toast('จดน้ำหนักแล้ว')});
$('runDay').onclick=()=>{const on=!(DAYS[fSel]&&DAYS[fSel].run);saveDay(fSel,{run:on});renderFood();toast(on?'วันวิ่ง: เพิ่มคาร์บ 25 g และน้ำ 0.5 L':'ยกเลิกวันวิ่ง')};

/* meal form */
let mcur={id:null,k:'b',it:[],m:null,fx:[],p:[]},mDelArmed=false;
$('mealKind').innerHTML=MK.map(x=>`<button class="chip" data-mk="${x[0]}">${x[1]}</button>`).join('');
$('amoods').innerHTML=[-2,-1,0,1,2].map(m=>`<button class="mood" data-am="${m}">${face(m)}${ML[m+2]}</button>`).join('');
$('afx').innerHTML=AFX.map(x=>`<button class="chip" data-fx="${esc(x)}">${x}</button>`).join('');
$('mwhen').innerHTML=[['ตอนนี้',0],['เมื่อวาน',1]].map(q=>`<button class="chip" data-mback="${q[1]}">${q[0]}</button>`).join('');
const kindFor=h=>h<10.5?'b':h<15.5?'l':'d';
function mState(){return{id:mcur.id,k:mcur.k,it:mcur.it.map(i=>Object.assign({},i)),m:mcur.m,fx:mcur.fx.slice(),p:mcur.p.slice(),s:$('m-note').value,dt:$('m-date').value,tm:$('m-time').value}}
function mEmpty(){return!mcur.it.length&&mcur.m===null&&!mcur.fx.length&&!mcur.p.length&&!$('m-note').value.trim()}
function renderMeal(){
  document.querySelectorAll('[data-mk]').forEach(b=>b.classList.toggle('on',b.dataset.mk===mcur.k));
  document.querySelectorAll('[data-am]').forEach(b=>b.classList.toggle('on',+b.dataset.am===mcur.m));
  document.querySelectorAll('[data-fx]').forEach(b=>b.classList.toggle('on',mcur.fx.includes(b.dataset.fx)));
  $('fItems').innerHTML=mcur.it.map((i,n)=>`<div class="fit"><div data-edit="${n}" class="fitn">${dthumb(i.n,'dth sm')}<div><h3>${esc(i.n)}</h3><small>${esc(i.u||'ส่วน')} · ${i.k?fmt(i.k*i.q)+' kcal':'ยังไม่มีค่า'}</small><small class="${i.k?'':'lf'}">${nutLine(i,i.q)}</small>${tagHTML(i)}</div></div>
    <div class="qty"><button data-qd="${n}" aria-label="ลด">−</button><b>${qtxt(i.q)}</b><button data-qu="${n}" aria-label="เพิ่ม">+</button></div><button class="x" data-rmit="${n}" aria-label="เอาออก">×</button>${i.tg&&TIPS[i.tg]?`<div class="tip">${TIPS[i.tg]}</div>`:''}</div>`).join('');
  const t=tot(mcur.it);
  $('mTot').textContent=mcur.it.length?`รวม ${fmt(t.k)} kcal · โปรตีน ${fmt(t.p)} g · คาร์บ ${fmt(t.c)} g · ไขมัน ${fmt(t.f)} g`:'';
  renderPhotos();
}
function recentFoods(){const c={},last={};for(const m of M)for(const i of m.it){c[i.n]=(c[i.n]||0)+1;if(!last[i.n]||m.d>last[i.n].d)last[i.n]={d:m.d,i}}
  return Object.keys(c).sort((a,b)=>c[b]-c[a]).slice(0,10).map(n=>last[n].i)}
let FR=[];
function renderSearch(){
  const q=$('fq').value.trim().toLowerCase();
  if(!q){FR=recentFoods();$('fRes').innerHTML=FR.length?`<div class="recent">${FR.map((f,i)=>`<button class="chip" data-fadd="${i}">${esc(f.n)}</button>`).join('')}</div>`:'';return}
  const rank=f=>{const n=f.n.toLowerCase();return n.startsWith(q)?0:n.includes(q)?1:(f.al||'').toLowerCase().includes(q)?2:9};
  const seen=new Set();FR=[...MYF,...FD].map((f,i)=>[rank(f),i,f]).filter(x=>x[0]<9).sort((x,y)=>x[0]-y[0]||x[1]-y[1]).map(x=>x[2]).filter(f=>!seen.has(f.n)&&seen.add(f.n)).slice(0,8);
  $('fRes').innerHTML=`<div class="fres">${FR.map((f,i)=>`<button data-fadd="${i}"><span>${esc(f.n)}</span><small>${esc(f.u||'ส่วน')} · ${fmt(f.k)} kcal</small></button>`).join('')}<button class="manual" data-fman="1">+ พิมพ์เอง "${esc($('fq').value.trim())}"</button></div>`;
}
function addItem(f){const it={n:f.n,u:f.u||'ส่วน',q:1};/* photo stays in my dishes, not copied into each meal */for(const x of NK)it[x]=+f[x]||0;it.tg=f.tg||'';mcur.it.push(it);$('fq').value='';$('fMan').hidden=true;renderSearch();renderMeal();saveDraftSoon();
  if(f.tg&&TIPS[f.tg])toast('มีคำแนะนำจากคู่มือใต้รายการนี้')}
const NF=[['k','แคล',''],['c','คาร์บ','g'],['p','โปรตีน','g'],['f','ไขมัน','g'],['sg','น้ำตาลที่เติม','g'],['na','โซเดียม','mg']];
function nutInputs(pre){return NF.map(([x,l,u])=>`<label><span>${l}${u?` <small>${u}</small>`:''}</span><input id="${pre}${x}" inputmode="decimal" autocomplete="off" placeholder="—"></label>`).join('')}
$('mNut').innerHTML=nutInputs('m');$('dNut').innerHTML=nutInputs('d');
function readNut(pre){const o={};for(const[x]of NF){const v=$(pre+x).value.trim();if(!v){o[x]=0;continue}const n=parseFloat(v.replace(',','.'));if(!isFinite(n)||n<0)return null;o[x]=n}return o}
function fillNut(pre,f){for(const[x]of NF)$(pre+x).value=f&&+f[x]?fv(+f[x]):''}
function saveMy(f,old){MYF=[f,...MYF.filter(x=>x.n!==f.n&&x.n!==old)].slice(0,300);DB.setMeta('myfoods',MYF).catch(()=>{})}
let manEdit=null;
function openMan(i){manEdit=i;const it=i==null?null:mcur.it[i];$('fMan').hidden=false;$('mn').value=it?it.n:$('fq').value.trim();fillNut('m',it);$('fq').value='';renderSearch();
  $('manAdd').textContent=it?'บันทึกค่าจานนี้':'เพิ่มจานนี้';$('fMan').scrollIntoView({block:'center'})}
function manualItem(){const n=$('mn').value.trim(),v=readNut('m');if(!n||!v)return null;
  const old=manEdit!=null&&mcur.it[manEdit]?mcur.it[manEdit].n:null,f=Object.assign({n,u:'จาน',tg:'',my:1},v),ph=myPh(old||n);if(ph)f.ph=ph;saveMy(f,old);return f}
function closeMan(){$('fMan').hidden=true;$('mn').value='';fillNut('m',null);manEdit=null}
$('manAdd').onclick=()=>{const f=manualItem();if(!f){toast($('mn').value.trim()?'ใส่ค่าเป็นตัวเลขนะ':'ใส่ชื่ออาหารก่อนนะ');return}
  if(manEdit!=null&&mcur.it[manEdit]){const it=mcur.it[manEdit];Object.assign(it,{n:f.n});for(const x of NK)it[x]=f[x];closeMan();renderMeal();saveDraftSoon();toast('แก้ค่าแล้ว แอปจำค่านี้ไว้ใช้ครั้งหน้า');return}
  closeMan();addItem(f);toast(f.k?'เพิ่มแล้ว แอปจำไว้ใช้ครั้งหน้า':'เพิ่มแล้ว เติมค่าทีหลังได้')};
const aiAsk=(n,u='จาน')=>`ช่วยประมาณค่าสารอาหารของ "${n}" 1 ${u} (ขนาดทั่วไปในไทย) ตอบเป็นตัวเลขอย่างเดียว:\nแคล (kcal):\nคาร์บ (g):\nโปรตีน (g):\nไขมัน (g):\nน้ำตาลที่เติม (g):\nโซเดียม (mg):`;
$('manAI').onclick=async()=>{const n=$('mn').value.trim();if(!n){toast('ใส่ชื่ออาหารก่อนนะ');return}toast(await copyText(aiAsk(n))?'คัดลอกคำถามแล้ว ไปวางในแอป AI แล้วเอาตัวเลขมาใส่':'คัดลอกไม่ได้')};
/* my dishes: every dish eaten or saved, with its nutrients and tags */
function dishList(){const m=new Map(),cnt={};
  for(const x of M.slice().sort((a,b)=>a.d<b.d?-1:1))for(const i of x.it){cnt[i.n]=(cnt[i.n]||0)+1;m.set(i.n,i)}
  for(const f of MYF.slice().reverse())m.set(f.n,f);
  return[...m.values()].map(f=>Object.assign({},f,{cnt:cnt[f.n]||0})).sort((a,b)=>(!a.k)-(!b.k)||(b.k?b.p*4/b.k:0)-(a.k?a.p*4/a.k:0)||b.cnt-a.cnt)}
function renderDishes(){const L2=dishList();
  $('fMoods').innerHTML=L2.length?`<div class="day"><span><b>จานของฉัน</b></span><span>${L2.length} จาน</span></div><p class="sub" style="margin:0 0 6px">ค่าต่อ 1 จาน เรียงจากโปรตีนต่อแคลสูงสุด (ป้ายม่วง กินได้มาก · ป้ายส้ม ควรกินน้อย) แตะเพื่อแก้ค่า</p>`+
    L2.slice(0,40).map(d=>`<div class="meal dish" data-dish="${esc(d.n)}">${d.ph?`<img class="dth" src="${esc(d.ph)}" alt="">`:''}<div><div class="mh"><b>${esc(d.n)}</b><span>${d.k?fmt(d.k)+' kcal':'—'}</span></div><small class="${d.k?'sub':'lf'}">${nutLine(d)}${d.cnt?` · กิน ${d.cnt} ครั้ง`:''}</small>${tagHTML(d)}</div></div>`).join(''):''}
/* food list: every food (built-in Thai table + eaten + my own) with its nutrients */
let fcFilter='all',fcSort='p';
const FCF=[['all','ทั้งหมด'],['my','ของฉัน'],['โปรตีนสูง','โปรตีนสูง'],['คาร์บสูง','คาร์บสูง'],['ไขมันสูง','ไขมันสูง'],['เค็ม','เค็ม'],['หวาน','หวาน']];
function catalog(){const m=new Map(),cnt={};
  for(const f of FD)m.set(f.n,Object.assign({},f,{src:'fd'}));
  for(const x of M.slice().sort((a,b)=>a.d<b.d?-1:1))for(const i of x.it){cnt[i.n]=(cnt[i.n]||0)+1;if(!m.has(i.n))m.set(i.n,Object.assign({},i,{src:'eat'}))}
  for(const f of MYF)m.set(f.n,Object.assign({},m.get(f.n)||{},f,{src:'my'}));
  return[...m.values()].map(f=>Object.assign(f,{cnt:cnt[f.n]||0}))}
const pRatio=d=>d.k?d.p*4/d.k:-1;
function renderFoodList(){const all=catalog(),q=$('fcq').value.trim().toLowerCase();
  let L2=all.filter(d=>(!q||d.n.toLowerCase().includes(q)||(d.al||'').toLowerCase().includes(q))&&(fcFilter==='all'||(fcFilter==='my'?d.src==='my'||d.cnt:dishTags(d).some(t=>t[0]===fcFilter))));
  L2.sort(fcSort==='k'?(a,b)=>(!a.k)-(!b.k)||a.k-b.k:fcSort==='n'?(a,b)=>a.n.localeCompare(b.n,'th'):(a,b)=>(!a.k)-(!b.k)||pRatio(b)-pRatio(a)||b.cnt-a.cnt);
  $('fcSub').textContent=`${all.length} รายการ · ของฉัน ${all.filter(d=>d.src==='my').length}`;
  $('fcF').innerHTML=FCF.map(([k,l])=>`<button class="chip ${fcFilter===k?'on':''}" data-fcf="${k}">${l}</button>`).join('');
  document.querySelectorAll('[data-fs]').forEach(b=>b.classList.toggle('on',b.dataset.fs===fcSort));
  const N=60;$('fcList').innerHTML=L2.length?L2.slice(0,N).map(d=>`<div class="meal dish" data-dish="${esc(d.n)}">${d.ph?`<img class="dth" src="${esc(d.ph)}" alt="">`:''}<div><div class="mh"><b>${esc(d.n)}</b><span>${d.k?fmt(d.k)+' kcal':'—'}</span></div><small class="${d.k?'sub':'lf'}">ต่อ 1 ${esc(d.u||'จาน')} · ${nutLine(d)}</small>${tagHTML(d)}${d.src==='my'?'<em class="dtag mine">ของฉัน</em>':''}</div></div>`).join('')+(L2.length>N?`<p class="sub" style="text-align:center">แสดง ${N} จาก ${L2.length} รายการ พิมพ์ค้นหาเพื่อดูเพิ่ม</p>`:'')
    :`<div class="empty">${q?`ไม่พบ "${esc(q)}"<br>กด + เพื่อเพิ่มอาหารนี้`:'ยังไม่มีรายการ'}</div>`}
$('fcq').addEventListener('input',renderFoodList);
let dOrig=null,dApply=true,dPh='';
function renderDPh(){$('dPh').innerHTML=dPh?`<div class="ph dph"><img src="${esc(dPh)}" data-dcrop="1" alt=""><button data-drm="1" aria-label="ลบรูป">×</button></div>`:`<button class="addph dph" id="dAddPh"><b>+</b>เพิ่มรูปจานนี้</button>`}
$('d-file').addEventListener('change',async ev=>{const f=ev.target.files[0];ev.target.value='';if(!f)return;const src=await loadScaled(f,2400);if(!src){toast('เปิดรูปนี้ไม่ได้');return}const d=await cropImage(src);if(d){dPh=await loadScaled(d,640)||d;renderDPh()}});
function openDish(n){const d=n==null?{n:$('fcq').value.trim(),u:'จาน',cnt:0}:catalog().find(x=>x.n===n);if(!d)return;dOrig=n;dApply=true;dPh=d.ph||'';renderDPh();$('dn').value=d.n;$('du').value=d.u||'จาน';fillNut('d',d);$('dApply').classList.toggle('on',dApply);
  $('dApply').hidden=!d.cnt;$('dUsed').textContent=`ใช้กับ ${d.cnt} รายการในมื้อที่จดไว้แล้วด้วย`;$('dTitle').textContent=n==null?'อาหารใหม่':'ค่าสารอาหาร';
  $('ddel').hidden=!MYF.some(x=>x.n===n);$('ddel').textContent=FD.some(x=>x.n===n)?'กลับไปใช้ค่าในตารางของแอป':'ลบอาหารนี้';ddelArmed=false;$('ddel').classList.remove('sure');show('dish')}
let ddelArmed=false;
function delDish(){if(!ddelArmed){ddelArmed=true;const b=$('ddel');b.classList.add('sure');b.textContent='แตะอีกครั้งเพื่อยืนยัน';return}
  MYF=MYF.filter(x=>x.n!==dOrig);DB.setMeta('myfoods',MYF).catch(()=>{});curScr='saved';renderAll();show('food');toast('เรียบร้อย')}
async function saveDish(){const n=$('dn').value.trim(),v=readNut('d');if(!n){toast('ใส่ชื่ออาหารก่อนนะ');return}if(!v){toast('ใส่ค่าเป็นตัวเลขนะ');return}
  const f=Object.assign({n,u:$('du').value.trim()||'จาน',tg:'',my:1},v);if(dPh)f.ph=dPh;saveMy(f,dOrig);let ch=[];
  if(dApply&&dOrig!=null&&!$('dApply').hidden){const now=Date.now();for(const m of M){let hit=false;for(const i of m.it)if(i.n===dOrig){i.n=n;for(const x of NK)i[x]=v[x];hit=true}if(hit){m.u=now;ch.push(m)}}
    if(ch.length)await DB.putIn('meals',ch).catch(()=>toast('บันทึกไม่สำเร็จ'))}
  curScr='saved';renderAll();show('food');toast(ch.length?`บันทึกแล้ว อัปเดต ${ch.length} มื้อ`:dOrig==null?'เพิ่มอาหารแล้ว':'บันทึกแล้ว')}
$('dAI').onclick=async()=>{const n=$('dn').value.trim();if(!n){toast('ใส่ชื่ออาหารก่อนนะ');return}toast(await copyText(aiAsk(n,$('du').value.trim()||'จาน'))?'คัดลอกคำถามแล้ว ไปวางในแอป AI แล้วเอาตัวเลขมาใส่':'คัดลอกไม่ได้')};
$('dApply').onclick=()=>{dApply=!dApply;$('dApply').classList.toggle('on',dApply)};
$('fq').addEventListener('input',renderSearch);
$('m-note').addEventListener('input',saveDraftSoon);
['m-date','m-time'].forEach(id=>$(id).addEventListener('input',()=>{document.querySelectorAll('[data-mback]').forEach(c=>c.classList.remove('on'));saveDraftSoon()}));
function mBack(n){const d=new Date();d.setDate(d.getDate()-n);$('m-date').value=ymd(d);if(n===0)$('m-time').value=hm(new Date());document.querySelectorAll('[data-mback]').forEach(c=>c.classList.toggle('on',+c.dataset.mback===n))}
function fillMeal(st,isEdit){mcur={id:st.id,k:st.k||'b',it:(st.it||[]).map(i=>Object.assign({},i)),m:st.m===undefined?null:st.m,fx:(st.fx||[]).slice(),p:(st.p||[]).slice()};
  $('m-note').value=st.s||'';$('m-date').value=st.dt;$('m-time').value=st.tm;$('fq').value='';closeMan();
  document.querySelectorAll('[data-mback]').forEach(c=>c.classList.remove('on'));
  $('mealTitle').textContent=isEdit?'แก้มื้อนี้':'มื้อใหม่';$('mdel').hidden=!isEdit;armMDel(false)}
function openMeal(m){
  const id=m?m.id:null;
  if(m){const[a,b]=m.d.split('T');fillMeal({id:m.id,k:m.k,it:m.it,m:m.m,fx:m.fx,p:m.p,s:m.s,dt:a,tm:b},true)}
  else{const now=new Date(),back=fSel!==ymd(TODAY);fillMeal({id:null,k:kindFor(now.getHours()+now.getMinutes()/60),dt:back?fSel:ymd(now),tm:back?'12:00':hm(now)},false);if(!back)mBack(0)}
  mOrig=JSON.stringify(mState());
  if(mdraft&&mdraft.id===id)fillMeal(mdraft,!!id);
  show('meal');renderMeal();renderSearch();
}
async function saveMeal(){
  if(!$('fMan').hidden&&$('mn').value.trim()){$('manAdd').click()}
  if(!mcur.it.length){toast('เพิ่มอาหารอย่างน้อย 1 อย่างนะ');return}
  if(!$('m-date').value){toast('ใส่วันที่ก่อนนะ');return}
  const d=`${$('m-date').value}T${$('m-time').value||'12:00'}`,now=Date.now();
  const it=mcur.it.map(i=>{const o={n:i.n,u:i.u,q:i.q,tg:i.tg||''};for(const x of NK)o[x]=+i[x]||0;return o});
  const data={d,k:mcur.k,it,m:mcur.m,fx:mcur.fx.slice(),p:mcur.p.slice(),s:$('m-note').value,u:now};
  let m=mcur.id&&M.find(x=>x.id===mcur.id);
  if(m)Object.assign(m,data);else{m=Object.assign({id:mcur.id||newId(),c:now},data);M.push(m)}
  try{await DB.putIn('meals',[m])}catch(_){toast('บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม');return}
  const wasEdit=!!mcur.id;mdraft=null;DB.setMeta('mdraft',null).catch(()=>{});curScr='saved';
  fSel=d.slice(0,10);renderAll();show('food');toast(wasEdit?'แก้แล้ว':`บันทึกแล้ว ${fmt(tot(it).k)} kcal`);
}
function armMDel(on){mDelArmed=on;const b=$('mdel');b.classList.toggle('sure',on);b.textContent=on?'แตะอีกครั้งเพื่อยืนยันลบ':'ลบมื้อนี้'}
async function delMeal(){if(!mDelArmed){armMDel(true);return}
  const id=mcur.id;M=M.filter(x=>x.id!==id);await DB.delIn('meals',id).catch(()=>{});
  mdraft=null;DB.setMeta('mdraft',null).catch(()=>{});curScr='saved';renderAll();show('food');toast('ลบแล้ว')}

/* goal screen */
let gEdit={};
$('gAct').innerHTML=ACT.map(a=>`<button class="chip" data-act="${a[1]}">${a[0]}</button>`).join('');
function goalRows(g,full){return`<table class="gt">
  <tr><td>พลังงาน</td><td>${fmt(g.k)} kcal</td></tr><tr><td>โปรตีน</td><td>${g.p} g</td></tr><tr><td>ไขมัน</td><td>${g.f} g</td></tr><tr><td>คาร์บ</td><td>${g.c} g</td></tr>
  ${full?`<tr><td>ไฟเบอร์</td><td>${g.fib}–30 g</td></tr>`:''}<tr><td>น้ำตาลที่เติม</td><td>ไม่เกิน 24 g</td></tr><tr><td>โซเดียม</td><td>ไม่เกิน 2,000 mg</td></tr><tr><td>น้ำเปล่า</td><td>${L1(g.wt)}–${L1(g.wtHi)} L</td></tr></table>`}
function readGoal(){return{sex:gEdit.sex||'m',act:gEdit.act||1.4,age:num($('gAge').value),h:num($('gH').value),w:num($('gW').value),t:num($('gT').value),k:num($('gK').value),p:num($('gP').value)}}
function renderGoalForm(){
  document.querySelectorAll('[data-sex]').forEach(b=>b.classList.toggle('on',b.dataset.sex===(gEdit.sex||'m')));
  document.querySelectorAll('[data-act]').forEach(b=>b.classList.toggle('on',+b.dataset.act===(gEdit.act||1.4)));
  const g=calcGoal(readGoal());
  $('gOut').innerHTML=g?`<h2>เป้าต่อวัน</h2><p class="sub">ใช้พลังงานพื้นฐาน ${fmt(g.bmr)} · ทั้งวัน ${fmt(g.tdee)} kcal${g.lose?` · กินน้อยกว่า 450 kcal ลดได้ราว 0.4–0.5 กก./สัปดาห์ ถึงเป้าในราว ${Math.max(1,Math.round(g.weeks))} สัปดาห์`:''}</p>${goalRows(g,true)}${g.low?'<div class="tip">ไม่ควรกินต่ำกว่านี้ ร่างกายจะดึงกล้ามเนื้อมาใช้</div>':''}`:'<p class="sub">กรอก อายุ ส่วนสูง และน้ำหนัก เพื่อดูเป้า</p>';
}
function openGoal(){const g=GIN||{};gEdit={sex:g.sex||'m',act:g.act||1.4};
  [['gAge','age'],['gH','h'],['gW','w'],['gT','t'],['gK','k'],['gP','p']].forEach(([id,k])=>$(id).value=g[k]||'');
  renderGoalForm()}
['gAge','gH','gW','gT','gK','gP'].forEach(id=>$(id).addEventListener('input',renderGoalForm));
async function saveGoal(){const g=readGoal();if(!calcGoal(g)){toast('กรอก อายุ ส่วนสูง และน้ำหนักก่อนนะ');return}
  GIN=Object.assign(g,{u:Date.now()});GOAL=calcGoal(GIN);await DB.setMeta('goal',GIN).catch(()=>{});
  curScr='saved';renderAll();show('food');toast('ตั้งเป้าแล้ว')}
function goalCard(){$('goalCard').innerHTML=GOAL?`<h2>เป้าหมายอาหาร</h2>${goalRows(GOAL)}<button class="btn light" data-go="goal">แก้เป้าหมาย</button>`:
  `<h2>เป้าหมายอาหาร</h2><p class="sub">ยังไม่ได้ตั้งเป้า กรอกอายุ ส่วนสูง น้ำหนัก แล้วแอปคำนวณให้ตามคู่มือ</p><button class="btn light" data-go="goal">ตั้งเป้าหมาย</button>`}

/* food summaries */
function daysIn(a,b){const out=[],end=new Date(Math.min(+b,+new Date(TODAY.getFullYear(),TODAY.getMonth(),TODAY.getDate()+1)));for(let d=new Date(a);d<end;d.setDate(d.getDate()+1))out.push(ymd(d));return out}
function avgW(a,b){const v=daysIn(a,b).map(k=>DAYS[k]&&DAYS[k].w).filter(Boolean);return v.length?v.reduce((x,y)=>x+y,0)/v.length:null}
function weightAdvice(end){
  if(!GOAL||!GOAL.lose)return'';
  const wk=i=>{const b=new Date(end);b.setDate(b.getDate()-7*i);const a=new Date(b);a.setDate(a.getDate()-7);return avgW(a,b)};
  const w0=wk(0),w1=wk(1),w2=wk(2);if(w0===null)return'';
  if(GOAL.t&&w0<=GOAL.t)return`<div class="advice">น้ำหนักเฉลี่ยถึงเป้า ${fmt1(GOAL.t)} กก. แล้ว ลองปรับเป้าเป็นแบบรักษาน้ำหนัก</div>`;
  let r,two=w2!==null;if(two)r=(w2-w0)/2;else if(w1!==null)r=w1-w0;else return'';
  const s=r>=0?`ลดเฉลี่ย ${fmt1(r)} กก./สัปดาห์`:`เพิ่มเฉลี่ย ${fmt1(-r)} กก./สัปดาห์`;
  const a=r<.2?'ลดแคล 100–150 kcal (ลดจากคาร์บหรือไขมัน ไม่ลดโปรตีน)':r<.3?'ใกล้ช่วงที่ดีแล้ว ทำต่อแล้วดูอีกสัปดาห์':r<=.6?'ดีแล้ว ทำต่อ':r<=.8?'ลดเร็วนิดหน่อย ดูอีกสัปดาห์':'ลดเร็วเกินไป เพิ่มแคล 100–150 kcal เพื่อไม่เสียกล้ามเนื้อ';
  return`<div class="advice">${s}${two?' (2 สัปดาห์)':''}: ${a}${two?'':'<br><small class="sub">กฎในคู่มือให้ดูค่าเฉลี่ย 2 สัปดาห์ติดก่อนปรับ</small>'}</div>`;
}
function foodStats(a,b){
  const ks=daysIn(a,b),logged=ks.filter(k=>mealsOn(k).length);
  const T=logged.map(k=>({k,t:dayTot(k),g:tgt(k)}));
  const av=x=>T.length?T.reduce((s,d)=>s+d.t[x],0)/T.length:0;
  const good=T.filter(d=>goodDay(d.t,d.g)).map(d=>d.k),other=T.filter(d=>!goodDay(d.t,d.g)).map(d=>d.k);
  const ms=M.filter(m=>{const d=parse(m.d);return d>=a&&d<b});
  const fx={};ms.forEach(m=>(m.fx||[]).forEach(x=>fx[x]=(fx[x]||0)+1));
  const am=(f)=>{const v=ms.filter(f).filter(m=>m.m!==null&&m.m!==undefined).map(m=>m.m);return v.length?v.reduce((x,y)=>x+y,0)/v.length:null};
  const moodOf=keys=>{const e=E.filter(x=>keys.includes(x.d.slice(0,10)));return e.length?avg(e):null};
  const wts=ks.map(k=>DAYS[k]&&DAYS[k].wt).filter(Boolean);
  return{ks,logged,T,av,good,other,ms,fx,
    kOver:T.filter(d=>d.g&&d.t.k>d.g.k+100).length,pOk:T.filter(d=>d.g&&d.t.p>=d.g.p*.9).length,
    naOver:T.filter(d=>d.t.na>2000).length,sgOver:T.filter(d=>d.t.sg>24).length,
    water:wts.length?wts.reduce((x,y)=>x+y,0)/wts.length:null,w:avgW(a,b),
    moodGood:moodOf(good),moodOther:moodOf(other),
    afterAvoid:am(m=>m.it.some(i=>i.tg)),afterOk:am(m=>!m.it.some(i=>i.tg))};
}
function kbars(vals,goal,lbls){const mx=Math.max(goal||0,...vals.map(v=>v||0))*1.1||1;
  return`<div class="kbars">${goal?`<div class="goal" style="bottom:${goal/mx*100}%"></div>`:''}${vals.map(v=>v?`<i class="${goal&&v>goal+100?'over':''}" style="height:${v/mx*100}%"></i>`:'<i class="none"></i>').join('')}</div>${lbls?`<div class="klbl">${lbls.map(x=>`<span>${x}</span>`).join('')}</div>`:''}`}
function foodCard(id,a,b,kind){
  const S=foodStats(a,b),el=$(id),prevA=new Date(a),prevB=new Date(a);
  if(kind==='w')prevA.setDate(prevA.getDate()-7);else if(kind==='m')prevA.setMonth(prevA.getMonth()-1);else prevA.setFullYear(prevA.getFullYear()-1);
  if(!S.logged.length&&S.w===null){el.innerHTML=`<h2>การกิน</h2><p class="sub">ยังไม่มีบันทึกอาหารในช่วงนี้ จดได้ที่แท็บ อาหาร</p>`;return}
  let vals;
  if(kind==='y'){vals=TM.map((_,i)=>{const s=foodStats(new Date(a.getFullYear(),i,1),new Date(a.getFullYear(),i+1,1));return s.logged.length?s.av('k'):0})}
  else{vals=[];for(let d=new Date(a);d<b;d.setDate(d.getDate()+1)){const k=ymd(d);vals.push(mealsOn(k).length?dayTot(k).k:0)}}
  const pw=avgW(prevA,a),L=[];
  if(S.logged.length){
    L.push(['แคลเฉลี่ยต่อวัน',`${fmt(S.av('k'))} kcal`],['โปรตีนเฉลี่ย',`${fmt(S.av('p'))} g`]);
    if(GOAL)L.push(['วันที่กินได้ตามเป้า',`${S.good.length} จาก ${S.logged.length} วัน`],['โปรตีนถึงเป้า',`${S.pOk} วัน`],['แคลเกินเป้า',`${S.kOver} วัน`]);
    L.push(['โซเดียมเกิน 2,000 mg',`${S.naOver} วัน`],['น้ำตาลที่เติมเกิน 24 g',`${S.sgOver} วัน`]);
  }
  if(S.water)L.push(['น้ำเปล่าเฉลี่ย',`${L1(S.water)} L`]);
  if(S.w!==null)L.push(['น้ำหนักเฉลี่ย',`${fmt1(S.w)} กก.${pw!==null?` (${S.w<=pw?'ลด':'เพิ่ม'} ${fmt1(Math.abs(S.w-pw))})`:''}`]);
  const ins=[];
  if(S.moodGood!==null&&S.moodOther!==null)ins.push(`วันที่กินตามเป้า ใจเฉลี่ย "${moodLbl(S.moodGood)}" · วันอื่น "${moodLbl(S.moodOther)}"`);
  if(S.afterAvoid!==null&&S.afterOk!==null)ins.push(`หลังกินของที่คู่มือให้เลี่ยง รู้สึก "${moodLbl(S.afterAvoid)}" · มื้ออื่น "${moodLbl(S.afterOk)}"`);
  const top=Object.entries(S.fx).sort((x,y)=>y[1]-x[1]).slice(0,4);
  if(top.length)ins.push('หลังกินรู้สึกบ่อย: '+top.map(([x,n])=>`${x} ${n}`).join(' · '));
  el.innerHTML=`<h2>การกิน</h2><div class="sub">${kind==='y'?'แคลเฉลี่ยต่อวัน รายเดือน':`แคลแต่ละวัน${GOAL?' เส้นประคือเป้า':''}`}</div>${kbars(vals,GOAL&&GOAL.k,kind==='w'?['จ','อ','พ','พฤ','ศ','ส','อา']:kind==='y'?TM.map(x=>x.replace(/\./g,'')):null)}
    ${L.map(([x,y])=>`<div class="fl"><span>${x}</span><b>${y}</b></div>`).join('')}
    ${ins.map(x=>`<div class="tip">${esc(x)}</div>`).join('')}${kind!=='y'?weightAdvice(b>new Date()?new Date(TODAY.getFullYear(),TODAY.getMonth(),TODAY.getDate()+1):b):''}`;
}
function foodText(a,b,kind){
  const S=foodStats(a,b);if(!S.logged.length&&S.w===null)return'';
  let t=`\n--- การกิน ---\n`;
  if(GOAL)t+=`เป้าต่อวัน: ${fmt(GOAL.k)} kcal · โปรตีน ${GOAL.p} g · ไขมัน ${GOAL.f} g · คาร์บ ${GOAL.c} g · น้ำตาลที่เติมไม่เกิน 24 g · โซเดียมไม่เกิน 2,000 mg · น้ำ ${L1(GOAL.wt)} L${GOAL.t?` · น้ำหนักเป้าหมาย ${fmt1(GOAL.t)} กก.`:''}\n`;
  if(S.logged.length)t+=`เฉลี่ยต่อวัน (จด ${S.logged.length} วัน): ${fmt(S.av('k'))} kcal · โปรตีน ${fmt(S.av('p'))} g · คาร์บ ${fmt(S.av('c'))} g · ไขมัน ${fmt(S.av('f'))} g · โซเดียม ${fmt(S.av('na'))} mg · น้ำตาลที่เติม ${fmt(S.av('sg'))} g\n`;
  if(S.w!==null)t+=`น้ำหนักเฉลี่ย ${fmt1(S.w)} กก.\n`;
  if(kind==='y'){for(let i=0;i<12;i++){const s=foodStats(new Date(a.getFullYear(),i,1),new Date(a.getFullYear(),i+1,1));if(s.logged.length||s.w!==null)t+=`${TMF[i]}: ${s.logged.length?`${fmt(s.av('k'))} kcal/วัน โปรตีน ${fmt(s.av('p'))} g (จด ${s.logged.length} วัน)`:'ไม่ได้จดอาหาร'}${s.w!==null?` · น้ำหนักเฉลี่ย ${fmt1(s.w)} กก.`:''}\n`}return t}
  for(const k of S.ks){const ms=mealsOn(k),d=DAYS[k]||{};if(!ms.length&&!d.w&&!d.wt)continue;const dd=parse(k),x=dayTot(k);
    t+=`\n[วัน${TDF[dd.getDay()]} ${thd(dd)}] ${fmt(x.k)} kcal · โปรตีน ${fmt(x.p)} g · คาร์บ ${fmt(x.c)} g · ไขมัน ${fmt(x.f)} g · โซเดียม ${fmt(x.na)} mg · น้ำตาล ${fmt(x.sg)} g${d.wt?` · น้ำ ${L1(d.wt)} L`:''}${d.w?` · น้ำหนักเช้า ${fmt1(d.w)} กก.`:''}${d.run?' · วันวิ่ง':''}\n`;
    for(const m of ms){const af=[m.m!==null&&m.m!==undefined?ML[m.m+2]:'',...(m.fx||[])].filter(Boolean).join(', ');
      t+=`- ${hm(parse(m.d))} ${MKL[m.k]||''}: ${m.it.map(i=>`${i.n}${i.q!==1?' ×'+qtxt(i.q):''}`).join(', ')} (${fmt(tot(m.it).k)} kcal)${af?` · หลังกิน: ${af}`:''}${m.s?` · ${m.s.replace(/\n/g,' ')}`:''}\n`}}
  return t;
}

/* ---------- goals I want to achieve (all on this device) ---------- */
/* ---------- food summary: week / month / year ---------- */
let sOff=0,sKind='w',sRange=null;
const weekStart=o=>{const d=new Date(TODAY.getFullYear(),TODAY.getMonth(),TODAY.getDate());d.setDate(d.getDate()-((d.getDay()+6)%7)+o*7);return d};
function renderSum(){TODAY=new Date();let a,b,lbl;
  if(sKind==='w'){a=weekStart(sOff);b=new Date(a);b.setDate(b.getDate()+7);const e=new Date(b);e.setDate(e.getDate()-1);lbl=`${a.getDate()} ${TM[a.getMonth()]} – ${e.getDate()} ${TM[e.getMonth()]} ${e.getFullYear()+543}`}
  else if(sKind==='m'){a=new Date(TODAY.getFullYear(),TODAY.getMonth()+sOff,1);b=new Date(a.getFullYear(),a.getMonth()+1,1);lbl=`${TMF[a.getMonth()]} ${a.getFullYear()+543}`}
  else{a=new Date(TODAY.getFullYear()+sOff,0,1);b=new Date(a.getFullYear()+1,0,1);lbl=`ปี ${a.getFullYear()+543}`}
  sRange=[a,b,lbl];$('sLbl').textContent=lbl;document.querySelectorAll('[data-sk]').forEach(x=>x.classList.toggle('on',x.dataset.sk===sKind));
  foodCard('sFood',a,b,sKind);$('sOut').hidden=true}
async function copySum(){const [a,b,lbl]=sRange,ft=foodText(a,b,sKind);
  const t=`บันทึกการกิน ${lbl}\nช่วยสรุปว่าการกินเป็นอย่างไรเทียบกับเป้า น้ำหนักเป็นอย่างไร และมีอะไรที่ควรปรับ\n`+(ft||'\n(ยังไม่มีบันทึกอาหารในช่วงนี้)\n'),o=$('sOut');o.textContent=t;o.hidden=false;
  toast(await copyText(t)?'คัดลอกแล้ว ไปวางในแอป AI ได้เลย':'คัดลอกไม่ได้ กดค้างที่ข้อความด้านล่างเพื่อคัดลอกเอง')}


/* ---------- medicines: list, daily ticks, calendar reminders (.ics) ---------- */
let MD=[],DOSE={},mdcur={id:null,t:[],wh:'',stop:''},mdDelArmed=false,mdOrig='';
const WH=['ก่อนอาหาร','หลังอาหาร','พร้อมอาหาร','ก่อนนอน'];
const TQ=['07:00','08:00','12:00','18:00','20:00','21:00'];
const medActive=(m,k)=>(!m.st||m.st<=k)&&(!m.stop||m.stop>k);
const medsOn=k=>MD.filter(m=>medActive(m,k)).sort((a,b)=>(a.n<b.n?-1:1));
const doseKey=(m,k,t)=>`${m.id}|${k}|${t}`;
function dosesOn(k){const out=[];for(const m of medsOn(k))for(const t of (m.t||[]).slice().sort())out.push({m,t,k:doseKey(m,k,t),done:!!DOSE[doseKey(m,k,t)]});return out.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:0)}
const nowHM=()=>hm(new Date());
function medLink(){const k=ymd(new Date()),ds=dosesOn(k);if(!ds.length)return'';const late=ds.filter(d=>!d.done&&d.t<=nowHM()),next=ds.find(d=>!d.done&&d.t>nowHM());
  return`<div class="flink alink ${late.length?'mlate':''}" data-go="meds"><span>${late.length?`ยังไม่ได้กินยา ${late.map(d=>`${d.t} ${esc(d.m.n)}`).join(', ')}`:next?`ยาถัดไป ${next.t} ${esc(next.m.n)}`:'กินยาวันนี้ครบแล้ว ✓'}</span><b>${ds.filter(d=>d.done).length}/${ds.length} ›</b></div>`}
function doseRow(d){return`<div class="step ${d.done?'on':''}"><button class="tick" data-dose="${esc(d.k)}" aria-label="กินแล้ว"></button><span><b class="dt0">${d.t}</b> ${esc(d.m.n)}${d.m.dose?` <small>${esc(d.m.dose)}</small>`:''}${d.m.wh?` <small>· ${esc(d.m.wh)}</small>`:''}${!d.done&&d.t<=nowHM()&&d.k.split('|')[1]===ymd(new Date())?' <em class="lf">เลยเวลา</em>':''}</span><small class="sub">${d.done?hm(new Date(DOSE[d.k].at)):''}</small></div>`}
function renderMeds(){const k=ymd(new Date()),ds=dosesOn(k),act=MD.filter(m=>!m.stop||m.stop>k),old=MD.filter(m=>m.stop&&m.stop<=k);
  $('mdSub').textContent=MD.length?`ยาที่กินอยู่ ${act.length} ตัว`:'จดยาและเวลากิน แล้วเพิ่มเตือนลงปฏิทิน iPhone';
  let h=ds.length?`<div class="card"><h2>วันนี้ ${ds.filter(d=>d.done).length}/${ds.length}</h2><p class="sub">แตะวงกลมเมื่อกินแล้ว</p>${ds.map(doseRow).join('')}</div>`:'';
  if(act.length){const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push(ymd(d))}
    h+=`<div class="card"><h2>7 วันที่ผ่านมา</h2><p class="sub">สีเต็ม = กินครบ · ครึ่ง = กินบางมื้อ · ว่าง = ไม่ได้ติ๊ก</p>${act.map(m=>`<div class="mweek"><span>${esc(m.n)}</span><div>${days.map(k2=>{const n=medActive(m,k2)?(m.t||[]).length:0,got=(m.t||[]).filter(t=>DOSE[doseKey(m,k2,t)]).length;return`<i class="${!n?'na':got>=n?'full':got?'half':''}" title="${k2}"></i>`}).join('')}</div></div>`).join('')}<div class="mweek lbl"><span></span><div>${days.map(k2=>`<small>${TD[parse(k2).getDay()]}</small>`).join('')}</div></div></div>`}
  h+=`<div class="day"><span><b>รายการยา</b></span><span>${MD.length?MD.length+' ตัว':''}</span></div>`;
  h+=act.length?act.map(medHTML).join(''):`<div class="empty">ยังไม่มียา<br>กด + เพื่อเพิ่มยาตัวแรก</div>`;
  if(act.length)h+=`<button class="btn" id="mdCal">เพิ่มเตือนกินยาลงปฏิทิน iPhone</button><p class="sub">กดแล้วเลือก "เพิ่มทั้งหมด" ปฏิทินจะเตือนตรงเวลาทุกวัน แม้แอปนี้ปิดอยู่ ถ้าแก้เวลายา ให้ลบนัดเดิมในปฏิทินแล้วกดปุ่มนี้ใหม่</p>`;
  if(old.length)h+=`<div class="day"><span><b>หยุดยาแล้ว</b></span><span>${old.length} ตัว</span></div>`+old.map(medHTML).join('');
  $('meds').innerHTML=h}
function medHTML(m){const k=ymd(new Date()),off=m.stop&&m.stop<=k;
  return`<div class="lab" data-med="${esc(m.id)}"><div class="mh"><b>${esc(m.n)}${m.dose?` <small class="sub">${esc(m.dose)}</small>`:''}</b><span class="sub">${off?'หยุดแล้ว':(m.t||[]).join(' · ')}</span></div><p>${[m.wh,m.st?`เริ่ม ${thd(parse(m.st))}`:'',m.stop?`หยุด ${thd(parse(m.stop))}`:''].filter(Boolean).map(esc).join(' · ')}</p>${m.s?`<p class="sub" style="margin:2px 0 0;white-space:pre-wrap">${esc(m.s)}</p>`:''}</div>`}
async function tickDose(key){if(DOSE[key]){delete DOSE[key];await DB.delIn('doses',key).catch(()=>{})}else{DOSE[key]={k:key,at:Date.now()};await DB.putIn('doses',[DOSE[key]]).catch(()=>toast('บันทึกไม่สำเร็จ'))}
  lsSet('daysDirty','1');renderMeds();renderLabs()}
/* form */
function mdState(){return{id:mdcur.id,n:$('md-n').value,dose:$('md-dose').value,t:mdcur.t.slice(),wh:mdcur.wh,st:$('md-st').value,stop:mdcur.stop,s:$('md-s').value}}
$('mdTQ').innerHTML=TQ.map(t=>`<button class="chip" data-mdt="${t}">${t}</button>`).join('');
$('mdWh').innerHTML=WH.map(w=>`<button class="chip" data-mdw="${w}">${w}</button>`).join('');
function renderMedForm(){document.querySelectorAll('[data-mdt]').forEach(b=>b.classList.toggle('on',mdcur.t.includes(b.dataset.mdt)));
  $('mdTimes').innerHTML=mdcur.t.filter(t=>!TQ.includes(t)).sort().map(t=>`<button class="chip on" data-mdt="${t}">${t} ×</button>`).join('');
  document.querySelectorAll('[data-mdw]').forEach(b=>b.classList.toggle('on',b.dataset.mdw===mdcur.wh));
  const b=$('mdStop');b.classList.toggle('on',!!mdcur.stop);b.textContent=mdcur.stop?`หยุดยานี้แล้ว ${thd(parse(mdcur.stop))} · แตะเพื่อยกเลิก`:'แตะเมื่อหมอให้หยุดยานี้'}
function fillMed(st,isEdit){mdcur={id:st.id,t:(st.t||[]).slice(),wh:st.wh||'',stop:st.stop||''};$('md-n').value=st.n||'';$('md-dose').value=st.dose||'';$('md-st').value=st.st||ymd(new Date());$('md-s').value=st.s||'';$('md-tc').value='';
  $('medTitle').textContent=isEdit?'แก้ยา':'ยาใหม่';$('mddel').hidden=!isEdit;armMdDel(false)}
function openMed(m){fillMed(m||{id:null},!!m);mdOrig=JSON.stringify(mdState());show('med');renderMedForm()}
function addTime(){const v=$('md-tc').value;if(!/^\d{2}:\d{2}$/.test(v))return false;if(!mdcur.t.includes(v))mdcur.t.push(v);$('md-tc').value='';renderMedForm();return true}
async function saveMed(){addTime();const n=$('md-n').value.trim();if(!n){toast('ใส่ชื่อยาก่อนนะ');return}
  if(!mdcur.t.length){toast('เลือกเวลากินอย่างน้อย 1 เวลานะ');return}
  const now=Date.now(),data={n,dose:$('md-dose').value.trim(),t:mdcur.t.slice().sort(),wh:mdcur.wh,st:$('md-st').value,stop:mdcur.stop,s:$('md-s').value,u:now};
  let m=MD.find(x=>x.id===mdcur.id);const wasEdit=!!m,timesChanged=m&&JSON.stringify(m.t)!==JSON.stringify(data.t);
  if(m)Object.assign(m,data);else{m=Object.assign({id:mdcur.id||newId(),c:now},data);MD.push(m)}
  try{await DB.putIn('meds',[m])}catch(_){toast('บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม');return}
  curScr='saved';renderAll();show('meds');toast(!wasEdit?'เพิ่มยาแล้ว กดปุ่มเพิ่มเตือนลงปฏิทินด้านล่างได้เลย':timesChanged?'แก้แล้ว อย่าลืมแก้เวลาในปฏิทินด้วย':'แก้แล้ว')}
function armMdDel(on){mdDelArmed=on;const b=$('mddel');b.classList.toggle('sure',on);b.textContent=on?'แตะอีกครั้งเพื่อยืนยันลบ':'ลบยานี้'}
async function delMed(){if(!mdDelArmed){armMdDel(true);return}const id=mdcur.id;MD=MD.filter(x=>x.id!==id);await DB.delIn('meds',id).catch(()=>{});curScr='saved';renderAll();show('meds');toast('ลบแล้ว ถ้าเคยเพิ่มลงปฏิทิน ให้ลบนัดในปฏิทินด้วย')}
/* calendar file: one daily repeating event per medicine time, alarm at the time; floating local time */
function icsFor(list){const z=s=>String(s).replace(/[\;,]/g,c=>'\\'+c).replace(/\n/g,'\\n'),stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  let t='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//sukkhaphap//TH\r\nCALSCALE:GREGORIAN\r\n';
  for(const m of list)for(const tm of m.t||[]){const day=(m.st&&m.st>ymd(new Date())?m.st:ymd(new Date())).replace(/-/g,''),hhmm=tm.replace(':','');
    t+=`BEGIN:VEVENT\r\nUID:${m.id}-${hhmm}@sukkhaphap\r\nDTSTAMP:${stamp}\r\nDTSTART:${day}T${hhmm}00\r\nDURATION:PT10M\r\nRRULE:FREQ=DAILY${m.stop?`;UNTIL=${m.stop.replace(/-/g,'')}T000000`:''}\r\nSUMMARY:${z(`กินยา ${m.n}${m.dose?' '+m.dose:''}`)}\r\nDESCRIPTION:${z([m.wh,m.s].filter(Boolean).join(' · ')||'จากแอปสมุดสุขภาพ')}\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${z('กินยา '+m.n)}\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT\r\n`}
  return t+'END:VCALENDAR\r\n'}
function addToCalendar(){const k=ymd(new Date()),list=MD.filter(m=>!m.stop||m.stop>k);if(!list.length)return;
  const blob=new Blob([icsFor(list)],{type:'text/calendar'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.target='_blank';
  if(!/iPhone|iPad|Mac/.test(navigator.userAgent))a.download='medicine-reminders.ics';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function medClick(T){
  const dz=T.closest('[data-dose]');if(dz){tickDose(dz.dataset.dose);return true}
  const md=T.closest('[data-med]');if(md){const m=MD.find(x=>x.id===md.dataset.med);if(m)openMed(m);return true}
  if(T.closest('#mdCal')){addToCalendar();return true}
  const mt=T.closest('[data-mdt]');if(mt){const v=mt.dataset.mdt,i=mdcur.t.indexOf(v);i<0?mdcur.t.push(v):mdcur.t.splice(i,1);renderMedForm();return true}
  if(T.closest('#mdTAdd')){if(!addTime())toast('เลือกเวลาในช่องก่อนนะ');return true}
  const mw=T.closest('[data-mdw]');if(mw){mdcur.wh=mdcur.wh===mw.dataset.mdw?'':mw.dataset.mdw;renderMedForm();return true}
  if(T.closest('#mdStop')){mdcur.stop=mdcur.stop?'':ymd(new Date());renderMedForm();return true}
  if(T.closest('#mddel')){delMed();return true}
  return false}

/* ---------- theme: light / dark / follow the phone ---------- */
const TH={light:{c:'#fffdfa',i:'ใช้หน้าจอสว่างตลอด'},dark:{c:'#26202c',i:'ใช้หน้าจอมืดตลอด สบายตาตอนกลางคืน'},auto:{i:'สว่างหรือมืดตามที่ตั้งไว้ในมือถือ'}};
let theme=TH[lsGet('theme')]?lsGet('theme'):'auto';
function applyTheme(){
  const r=document.documentElement,f=theme!=='auto';
  if(f)r.dataset.theme=theme;else delete r.dataset.theme;
  $('tcL').content=f?TH[theme].c:'#fffdfa';$('tcD').content=f?TH[theme].c:'#26202c';
  document.querySelectorAll('[data-th]').forEach(b=>b.classList.toggle('on',b.dataset.th===theme));$('thmInfo').textContent=TH[theme].i;
}
$('thmSeg').addEventListener('click',e=>{const b=e.target.closest('[data-th]');if(!b)return;e.stopPropagation();theme=b.dataset.th;lsSet('theme',theme);applyTheme()});
applyTheme();

/* ---------- backup / import ---------- */
const pending=()=>[...L,...M,...MD].filter(r=>!lsGet('lastBackup')||(r.u||0)>+new Date(lsGet('lastBackup')));
const SZ={s:{max:800,q:.6}},bkSz='s';
function smallPhoto(d){const o=SZ[bkSz];if(!o.max)return Promise.resolve(d);return new Promise(res=>{const im=new Image();
  im.onload=()=>{const k=Math.min(1,o.max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);const n=c.toDataURL('image/jpeg',o.q);res(n.length<d.length?n:d)};
  im.onerror=()=>res(d);im.src=d})}
async function smallList(list){const out=[];for(const e of list){const c=Object.assign({},e);c.p=[];for(const d of e.p||[])c.p.push(await smallPhoto(d));out.push(c)}return out}
function bkInfo(){const last=lsGet('lastBackup'),pn=pending().length,days=last?Math.floor((Date.now()-new Date(last))/864e5):null;
  $('bkInfo').textContent=`${L.length} ผลตรวจ · ${M.length} มื้อ · ${MD.length} ยา · สำรองล่าสุด: ${last?thd(new Date(last))+(days>0?` (${days} วันก่อน)`:' (วันนี้)'):'ยังไม่เคยสำรอง'}${pn?` · มีเรื่องใหม่ ${pn} เรื่องที่ยังไม่ได้สำรอง`:''}`;
  $('bkCard').classList.toggle('warn',pn>0);$('verLbl').textContent=`สมุดสุขภาพ เวอร์ชัน ${VER}`;}
async function saveFile(blob,name,type){
  const file=new File([blob],name,{type});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file]});return true}catch(err){if(err&&err.name==='AbortError')return false}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true;
}
const stamp=()=>{const d=new Date();return`${ymd(d)}-${pad(d.getHours())}${pad(d.getMinutes())}`};
async function exportJson(){
  if(!L.length&&!M.length&&!MD.length&&!Object.keys(DAYS).length&&!GIN){toast('ยังไม่มีข้อมูลให้สำรอง');return}
  toast('กำลังเตรียมไฟล์…');
  const blob=new Blob([JSON.stringify({app:'sukkhaphap',version:VER,exported:new Date().toISOString(),labs:L,labdef:LDEF,meds:MD,doses:Object.values(DOSE),meals:await smallList(M),days:Object.values(DAYS),goal:GIN,myfoods:MYF})],{type:'application/json'});
  if(await saveFile(blob,`sukkhaphap-${stamp()}.json`,'application/json')){lsSet('lastBackup',new Date().toISOString());lsSet('daysDirty','');bkInfo();toast(`สำรองแล้ว · ไฟล์ ${Math.max(1,Math.round(blob.size/1024))} KB`)}
}
const validMeal=m=>m&&typeof m.id==='string'&&typeof m.d==='string'&&/^\d{4}-\d{2}-\d{2}/.test(m.d)&&Array.isArray(m.it);
function cleanMeal(m){const fx=Array.isArray(m.fx)?m.fx.filter(x=>typeof x==='string'):[];
  const it=m.it.filter(i=>i&&typeof i.n==='string').map(i=>{const o={n:i.n,u:String(i.u||'ส่วน'),q:+i.q>0?+i.q:1,tg:TIPS[i.tg]?i.tg:''};for(const x of NK)o[x]=+i[x]||0;return o});
  return{id:m.id,d:m.d,k:MKL[m.k]?m.k:'s',it,m:Number.isInteger(m.m)&&m.m>=-2&&m.m<=2?m.m:null,fx,s:String(m.s||''),p:Array.isArray(m.p)?m.p.filter(p=>typeof p==='string'&&p.startsWith('data:image/')):[],c:m.c||0,u:m.u||0}}
const validLab=r=>r&&typeof r.id==='string'&&typeof r.d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.d)&&r.v&&typeof r.v==='object'&&!Array.isArray(r.v);
const cleanLab=r=>{const v={};for(const k in r.v){const n=+r.v[k];if(k.length<40&&isFinite(n)&&n>=0)v[k]=n}return{id:r.id,d:r.d,w:String(r.w||''),v,s:String(r.s||''),c:+r.c||0,u:+r.u||0}};
/* reads this app's .json and สมุดใจ backups (.zip or .json, keys labs + labdef) */
async function importFile(file){
  toast('กำลังนำเข้า…');let data;
  try{
    if(/\.zip$/i.test(file.name)||file.type.includes('zip')){const zip=await JSZip.loadAsync(file),j=zip.file('data.json');if(!j)throw 0;data=JSON.parse(await j.async('string'));
for(const e of [...(data.entries||[]),...(Array.isArray(data.meals)?data.meals:[])])e.p=await Promise.all((e.p||[]).map(async p=>{if(String(p).startsWith('data:'))return p;const f=zip.file(p);return f?'data:image/jpeg;base64,'+await f.async('base64'):null})).then(a=>a.filter(Boolean));}
    else data=JSON.parse(await file.text());
  }catch(_){toast('ไฟล์นี้เปิดไม่ได้ ใช้ไฟล์สำรองจากสมุดสุขภาพหรือสมุดใจนะ');return}
  const inc=(data&&Array.isArray(data.labs)?data.labs:[]).filter(validLab);
  const ld=data&&data.labdef;
  const incM=(data&&Array.isArray(data.meals)?data.meals:[]).filter(validMeal),incD=(data&&Array.isArray(data.days)?data.days:[]).filter(d=>d&&/^\d{4}-\d{2}-\d{2}$/.test(d.k));
  const incMd=(data&&Array.isArray(data.meds)?data.meds:[]).filter(m=>m&&typeof m.id==='string'&&typeof m.n==='string'&&Array.isArray(m.t)),incDo=(data&&Array.isArray(data.doses)?data.doses:[]).filter(d=>d&&typeof d.k==='string'&&d.k.split('|').length===3);
  if(!inc.length&&!incM.length&&!incD.length&&!incMd.length&&!(data&&data.goal)){toast('ไม่พบผลตรวจหรือข้อมูลอาหารในไฟล์นี้');return}
  const lm=new Map(L.map(r=>[r.id,r])),put=[];let added=0,updated=0;
  for(const r of inc){const x=cleanLab(r),old=lm.get(x.id);if(!old){lm.set(x.id,x);put.push(x);added++}else if(x.u>(old.u||0)){lm.set(x.id,x);put.push(x);updated++}}
  if(ld&&typeof ld==='object'){const ks=new Set((LDEF.cu||[]).map(c=>c.k));LDEF.cu=[...(LDEF.cu||[]),...(Array.isArray(ld.cu)?ld.cu:[]).filter(c=>c&&typeof c.k==='string'&&typeof c.n==='string'&&!ks.has(c.k)).map(c=>({k:c.k,n:c.n,u:String(c.u||'')}))];
    if(ld.th&&typeof ld.th==='object'&&(+ld.u||0)>(LDEF.u||0)){const th={};for(const k in ld.th){const o=ld.th[k];if(o&&typeof o==='object')th[k]={hi:o.hi==null||!isFinite(+o.hi)?null:+o.hi,lo:o.lo==null||!isFinite(+o.lo)?null:+o.lo}}LDEF.th=Object.assign({},LDEF.th,th);LDEF.u=+ld.u}
    DB.setMeta('labdef',LDEF).catch(()=>{})}
  const mm=new Map(M.map(m=>[m.id,m])),putM=[];
  for(const m of incM){const x=cleanMeal(m),old=mm.get(x.id);if(!old){mm.set(x.id,x);putM.push(x);added++}else if(x.u>(old.u||0)){mm.set(x.id,x);putM.push(x);updated++}}
  const putD=[];for(const d of incD){const old=DAYS[d.k];if(!old||(d.u||0)>(old.u||0)){const x={k:d.k,w:num(d.w),wt:Math.max(0,+d.wt||0),run:!!d.run,u:d.u||0};DAYS[d.k]=x;putD.push(x)}}
  if(data.goal&&calcGoal(data.goal)&&(!GIN||(data.goal.u||0)>(GIN.u||0))){const g=data.goal;GIN={sex:g.sex==='f'?'f':'m',act:+g.act||1.4,age:num(g.age),h:num(g.h),w:num(g.w),t:num(g.t),k:num(g.k),p:num(g.p),u:g.u||0};GOAL=calcGoal(GIN);DB.setMeta('goal',GIN).catch(()=>{})}
  if(Array.isArray(data.myfoods)){for(const f of data.myfoods){if(!f||typeof f.n!=='string'||!isFinite(+f.k))continue;const x={n:f.n,u:String(f.u||'จาน'),tg:'',my:1};for(const k of NK)x[k]=Math.max(0,+f[k]||0);if(typeof f.ph==='string'&&f.ph.startsWith('data:image/'))x.ph=f.ph;
    const old=MYF.find(y=>y.n===x.n);if(!old)MYF.push(x);else{if(!old.k&&x.k)for(const k of NK)old[k]=x[k];if(!old.ph&&x.ph)old.ph=x.ph}}DB.setMeta('myfoods',MYF).catch(()=>{})}
  const dm=new Map(MD.map(m=>[m.id,m])),putMd=[];const okd=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';
  for(const m of incMd){const x={id:m.id,n:m.n,dose:String(m.dose||''),t:m.t.filter(t=>/^\d{2}:\d{2}$/.test(t)),wh:String(m.wh||''),st:okd(m.st),stop:okd(m.stop),s:String(m.s||''),c:+m.c||0,u:+m.u||0},old=dm.get(x.id);if(!old){dm.set(x.id,x);putMd.push(x);added++}else if(x.u>(old.u||0)){dm.set(x.id,x);putMd.push(x);updated++}}
  const putDo=incDo.filter(d=>!DOSE[d.k]).map(d=>({k:d.k,at:+d.at||0}));for(const d of putDo)DOSE[d.k]=d;
  try{await DB.putIn('meds',putMd);await DB.putIn('doses',putDo);await DB.putIn('labs',put);await DB.putIn('meals',putM);await DB.putIn('days',putD)}catch(_){toast('นำเข้าไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม');return}
  L=[...lm.values()];M=[...mm.values()];MD=[...dm.values()];renderAll();bkInfo();
  if(!added&&!updated&&putD.length){toast(`นำเข้าแล้ว ข้อมูลน้ำและน้ำหนัก ${putD.length} วัน`);return}
  toast(added||updated?`นำเข้าแล้ว เพิ่มใหม่ ${added} เรื่อง${updated?` อัปเดต ${updated} เรื่อง`:''}`:'ทุกเรื่องในไฟล์มีอยู่แล้ว ไม่มีอะไรซ้ำ');
}
$('bkJson').onclick=()=>exportJson().catch(()=>toast('สำรองไม่สำเร็จ ลองอีกครั้ง'));
$('imBtn').onclick=()=>$('imFile').click();
$('imFile').addEventListener('change',ev=>{const f=ev.target.files[0];ev.target.value='';if(f)importFile(f)});

/* ---------- navigation ---------- */
const SCR=['labs','labi','lab','meds','med','food','day','meal','goal','dish','sum','more'];
const NAVOF={labi:'labs',lab:'labs',meal:'food',goal:'more',med:'meds',dish:'food',day:'food',sum:'food'};
function show(v){
  if(curScr==='meal'&&v!=='meal'){flushDraft();if(mdraft)toast('เก็บที่จดไว้ให้แล้ว กด + ในหน้าอาหารเพื่อจดต่อ')}
  if(v==='goal'&&curScr!=='goal')openGoal();
  if(curScr==='lab'&&v!=='lab'){flushDraft();if(ldraft)toast('เก็บที่จดไว้ให้แล้ว แตะผลตรวจเดิมหรือกด + เพื่อจดต่อ')}
  curScr=v;
  const sv=v==='lab'||v==='meal'||v==='goal'||v==='med'||v==='dish',fab=$('fab');fab.textContent=sv?'บันทึก':'+';fab.classList.toggle('fsave',sv);fab.setAttribute('aria-label',sv?'บันทึก':v==='food'?'เพิ่มอาหาร':v==='day'||v==='sum'?'จดมื้อใหม่':v==='meds'?'เพิ่มยา':'จดผลตรวจใหม่');
  SCR.forEach(s=>$('s-'+s).hidden=s!==v);
  document.querySelectorAll('.nav [data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===(NAVOF[v]||v)));
  if(v==='labs')renderLabs();
  if(v==='labi')renderLabItem();
  if(v==='more')bkInfo();
  if(v==='food')renderFoodList();
  if(v==='day')renderFood();
  if(v==='sum')renderSum();
  if(v==='meds')renderMeds();
  $('s-'+v).scrollTop=0;
}
document.addEventListener('click',ev=>{
  const T=ev.target;
  if(T.closest('#fab')){curScr==='lab'?saveLab():curScr==='meal'?saveMeal():curScr==='goal'?saveGoal():curScr==='med'?saveMed():curScr==='dish'?saveDish():curScr==='meds'?openMed(null):curScr==='food'?openDish(null):curScr==='day'||curScr==='sum'?openMeal(null):openLab(null);return}
  const g=T.closest('[data-go]');if(g){show(g.dataset.go);return}
  if(T.closest('#lCopy')){copyLabs();return}
  if(labClick(T))return;
  if(medClick(T))return;
  if(T.closest('#sCopy')){copySum();return}
  const sk=T.closest('[data-sk]');if(sk){sKind=sk.dataset.sk;sOff=0;renderSum();return}
  const so=T.closest('[data-so]');if(so){sOff+=+so.dataset.so;renderSum();return}
  const pi=T.closest('[data-ph]');if(pi){const lb=document.createElement('div');lb.className='lb';lb.innerHTML=`<img src="${esc(pi.src)}" alt="">`;lb.onclick=()=>lb.remove();$('app').appendChild(lb);return}
  const cp=T.closest('[data-crop]');if(cp){const i=+cp.dataset.crop,arr=phArr();cropImage(arr[i]).then(d=>{if(d){arr[i]=d;renderPhotos();saveDraftSoon()}});return}
  const rp=T.closest('[data-rmph]');if(rp){phArr().splice(+rp.dataset.rmph,1);renderPhotos();saveDraftSoon();return}
  if(T.closest('#addph')){$('f-file').click();return}
  if(T.closest('#mdel')){delMeal();return}
  const ml=T.closest('[data-meal]');if(ml){const m=M.find(x=>x.id===ml.dataset.meal);if(m)openMeal(m);return}
  const fl=T.closest('[data-fday]');if(fl){fSel=fl.dataset.fday;show('food');return}
  const fd=T.closest('[data-fd]');if(fd){const d=parse(fSel);d.setDate(d.getDate()+(+fd.dataset.fd));fSel=ymd(d);renderFood();$('s-food').scrollTop=0;return}
  const cu=T.closest('[data-cup]');if(cu){const i=+cu.dataset.cup,have=((DAYS[fSel]||{}).wt||0)/250;saveDay(fSel,{wt:(i+1===have?i:i+1)*250});renderFood();return}
  const fa=T.closest('[data-fadd]');if(fa){const f=FR[+fa.dataset.fadd];if(f)addItem(f);return}
  if(T.closest('[data-fman]')){openMan(null);return}
  const ed=T.closest('[data-edit]');if(ed){openMan(+ed.dataset.edit);return}
  if(T.closest('#dAddPh')){$('d-file').click();return}
  if(T.closest('[data-drm]')){dPh='';renderDPh();return}
  if(T.closest('[data-dcrop]')){cropImage(dPh).then(async d=>{if(d){dPh=await loadScaled(d,640)||d;renderDPh()}});return}
  const fcf=T.closest('[data-fcf]');if(fcf){fcFilter=fcf.dataset.fcf;renderFoodList();return}
  const fs=T.closest('[data-fs]');if(fs){fcSort=fs.dataset.fs;renderFoodList();return}
  if(T.closest('#ddel')){delDish();return}
  const dz2=T.closest('[data-dish]');if(dz2){openDish(dz2.dataset.dish);return}
  const qu=T.closest('[data-qu]');if(qu){const i=mcur.it[+qu.dataset.qu];i.q=Math.min(10,i.q+.5);renderMeal();saveDraftSoon();return}
  const qd=T.closest('[data-qd]');if(qd){const i=mcur.it[+qd.dataset.qd];i.q=Math.max(.5,i.q-.5);renderMeal();saveDraftSoon();return}
  const ri=T.closest('[data-rmit]');if(ri){mcur.it.splice(+ri.dataset.rmit,1);renderMeal();saveDraftSoon();return}
  const mk=T.closest('[data-mk]');if(mk){mcur.k=mk.dataset.mk;renderMeal();saveDraftSoon();return}
  const am=T.closest('[data-am]');if(am){const v=+am.dataset.am;mcur.m=mcur.m===v?null:v;renderMeal();saveDraftSoon();return}
  const fx=T.closest('[data-fx]');if(fx){const v=fx.dataset.fx,i=mcur.fx.indexOf(v);i<0?mcur.fx.push(v):mcur.fx.splice(i,1);renderMeal();saveDraftSoon();return}
  const mb=T.closest('[data-mback]');if(mb){mBack(+mb.dataset.mback);saveDraftSoon();return}
  const sx=T.closest('[data-sex]');if(sx){gEdit.sex=sx.dataset.sex;renderGoalForm();return}
  const ac=T.closest('[data-act]');if(ac){gEdit.act=+ac.dataset.act;renderGoalForm();return}
});
let tt;function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2600)}
function renderAll(){TODAY=new Date();renderLabs();renderMeds();renderFood();renderFoodList();if(curScr==='labi')renderLabItem();if(curScr==='sum')renderSum()}
document.addEventListener('visibilitychange',()=>{if(document.hidden){flushDraft();return}
  const was=ymd(TODAY);TODAY=new Date();if(ymd(TODAY)!==was){if(fSel===was)fSel=ymd(TODAY);renderAll()}});

/* ---------- app lock: no pinch/double-tap zoom, no long-press menu or selection ---------- */
['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
let lastTap=0;document.addEventListener('touchend',e=>{const n=Date.now();if(n-lastTap<350&&!e.target.closest('input,textarea,pre'))e.preventDefault();lastTap=n},{passive:false});
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea,pre'))e.preventDefault()});
document.addEventListener('selectstart',e=>{if(!e.target.closest('input,textarea,pre'))e.preventDefault()});

/* ---------- version banners ---------- */
function banner(html,btn,onBtn){const b=$('banner');b.innerHTML=`<div>${html}</div>${btn?`<button id="bnBtn">${btn}</button>`:''}<button class="x" id="bnX" aria-label="ปิด">✕</button>`;b.hidden=false;
  $('bnX').onclick=()=>{b.hidden=true};if(btn)$('bnBtn').onclick=onBtn}
let swReg=null,offerUpdate=null;
$('chkUpd').onclick=async()=>{
  const b=$('chkUpd');b.disabled=true;b.textContent='กำลังตรวจ…';
  try{if(swReg){await swReg.update();await new Promise(r=>setTimeout(r,1500))}}catch(_){}
  b.disabled=false;b.textContent='ตรวจหาเวอร์ชันใหม่';
  const w=swReg&&(swReg.waiting||swReg.installing);
  if(w&&offerUpdate)offerUpdate(w);else banner(`เป็นเวอร์ชันล่าสุดแล้ว (เวอร์ชัน ${VER})`);
};
const lastVer=lsGet('ver');
if(lastVer&&lastVer!==VER)banner(`อัปเดตเป็นเวอร์ชันล่าสุดแล้ว (เวอร์ชัน ${VER})<small>${esc(NEWS[VER]||'')}</small>`);
lsSet('ver',VER);
if('serviceWorker' in navigator&&location.protocol!=='file:'){
  let reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloading)return;reloading=true;location.reload()});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
    swReg=reg;
    const offer=w=>banner('มีเวอร์ชันใหม่<small>กดอัปเดตได้เลย ข้อมูลไม่หาย</small>','อัปเดต',()=>{flushDraft();w.postMessage('skip')});
    offerUpdate=offer;
    if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting);
    reg.addEventListener('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)offer(w)})});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})});
  }).catch(()=>{});
}

/* ---------- start ---------- */
(async()=>{
  try{await DB.open();L=(await DB.allOf('labs'))||[];LDEF=Object.assign({cu:[],th:{}},(await DB.getMeta('labdef'))||{});ldraft=(await DB.getMeta('ldraft'))||null;
    M=(await DB.allOf('meals'))||[];for(const d of (await DB.allOf('days'))||[])DAYS[d.k]=d;
    GIN=(await DB.getMeta('goal'))||null;GOAL=calcGoal(GIN);MYF=(await DB.getMeta('myfoods'))||[];mdraft=(await DB.getMeta('mdraft'))||null;
    MD=(await DB.allOf('meds'))||[];for(const d of (await DB.allOf('doses'))||[])DOSE[d.k]=d}
  catch(_){toast('เปิดที่เก็บข้อมูลไม่ได้ ถ้าใช้โหมดส่วนตัวอยู่ ให้ปิดก่อน')}
  renderAll();
})();
}
