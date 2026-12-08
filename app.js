/* สมุดสุขภาพ — health checkup log PWA. All data stays on this device (IndexedDB). */
'use strict';
{
const VER='1.0.0';
const NEWS={'1.0.0':'เวอร์ชันแรก: จดผลตรวจสุขภาพ เทียบครั้งก่อน กราฟแนวโน้ม เกณฑ์เตือน สำรองและนำเข้าไฟล์ (นำเข้าผลตรวจจากไฟล์สำรองของสมุดใจได้)'};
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

/* ---------- storage (IndexedDB) ---------- */
const DB={
  db:null,
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('sukkhaphap',1);r.onupgradeneeded=()=>{const db=r.result,has=n=>db.objectStoreNames.contains(n);
    if(!has('labs'))db.createObjectStore('labs',{keyPath:'id'});if(!has('meta'))db.createObjectStore('meta')};r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
  tx(store,mode,fn){return new Promise((res,rej)=>{const t=this.db.transaction(store,mode),s=t.objectStore(store);const out=fn(s);t.oncomplete=()=>res(out&&out.result);t.onerror=()=>rej(t.error)})},
  allOf(st){return this.tx(st,'readonly',s=>s.getAll())},
  putIn(st,a){return this.tx(st,'readwrite',s=>{a.forEach(e=>s.put(e))})},
  delIn(st,id){return this.tx(st,'readwrite',s=>{s.delete(id)})},
  getMeta(k){return this.tx('meta','readonly',s=>s.get(k))},
  setMeta(k,v){return this.tx('meta','readwrite',s=>{v==null?s.delete(k):s.put(v,k)})}
};
let curScr='labs',dTimer;
function saveDraftSoon(){clearTimeout(dTimer);dTimer=setTimeout(flushDraft,400)}
function flushDraft(){clearTimeout(dTimer);if(curScr!=='lab')return;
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
  if(!rs.length){$('labs').innerHTML=`<div class="empty">ยังไม่มีผลตรวจ<br>กด + เพื่อจดผลตรวจครั้งแรก<br><small>เคยจดไว้ในสมุดใจ? ไปที่ อื่นๆ › นำเข้าไฟล์สำรอง</small></div>`;return}
  const rows=labDefs().map(d=>{const has=rs.filter(r=>r.v[d.k]!=null);if(!has.length)return'';const r=has[has.length-1],x=r.v[d.k],p=has.length>1?has[has.length-2].v[d.k]:null,f=flagOf(d.k,x);
    return`<div class="lr" data-li="${esc(d.k)}"><div><b>${esc(d.n)}</b>${d.h?` <small>${esc(d.h)}</small>`:''}<small class="ln">${thd(parse(r.d))}${p!=null?` · ครั้งก่อน ${fv(p)} · ${diffTxt(x,p)}`:''}${f?` · <em class="lf">${flagTxt(d.k,f)}</em>`:''}</small></div><span class="lv ${f?'lf':''}">${fv(x)} <small>${esc(d.u)}</small></span></div>`}).join('');
  $('labs').innerHTML=`<div class="card"><h2>ค่าล่าสุด</h2><p class="sub">แตะรายการเพื่อดูแนวโน้มและตั้งเกณฑ์เตือน</p>${rows}</div><div class="day"><span><b>ครั้งที่ตรวจ</b></span><span>${rs.length} ครั้ง</span></div>`+rs.slice().reverse().map(labHTML).join('')+`<button class="copy" id="lCopy">คัดลอกผลตรวจ ไปให้ AI ช่วยดู</button><pre class="out" id="lOut" hidden></pre>`;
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
const pending=()=>L.filter(r=>!lsGet('lastBackup')||(r.u||0)>+new Date(lsGet('lastBackup')));
function bkInfo(){const last=lsGet('lastBackup'),pn=pending().length,days=last?Math.floor((Date.now()-new Date(last))/864e5):null;
  $('bkInfo').textContent=`${L.length} ผลตรวจ · สำรองล่าสุด: ${last?thd(new Date(last))+(days>0?` (${days} วันก่อน)`:' (วันนี้)'):'ยังไม่เคยสำรอง'}${pn?` · มีผลตรวจใหม่ ${pn} ครั้งที่ยังไม่ได้สำรอง`:''}`;
  $('bkCard').classList.toggle('warn',pn>0);$('verLbl').textContent=`สมุดสุขภาพ เวอร์ชัน ${VER}`}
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
  if(!L.length){toast('ยังไม่มีผลตรวจให้สำรอง');return}
  const blob=new Blob([JSON.stringify({app:'sukkhaphap',version:VER,exported:new Date().toISOString(),labs:L,labdef:LDEF})],{type:'application/json'});
  if(await saveFile(blob,`sukkhaphap-${stamp()}.json`,'application/json')){lsSet('lastBackup',new Date().toISOString());bkInfo();toast(`สำรองแล้ว ${L.length} ครั้ง`)}
}
const validLab=r=>r&&typeof r.id==='string'&&typeof r.d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.d)&&r.v&&typeof r.v==='object'&&!Array.isArray(r.v);
const cleanLab=r=>{const v={};for(const k in r.v){const n=+r.v[k];if(k.length<40&&isFinite(n)&&n>=0)v[k]=n}return{id:r.id,d:r.d,w:String(r.w||''),v,s:String(r.s||''),c:+r.c||0,u:+r.u||0}};
/* reads this app's .json and สมุดใจ backups (.zip or .json, keys labs + labdef) */
async function importFile(file){
  toast('กำลังนำเข้า…');let data;
  try{
    if(/\.zip$/i.test(file.name)||file.type.includes('zip')){const zip=await JSZip.loadAsync(file),j=zip.file('data.json');if(!j)throw 0;data=JSON.parse(await j.async('string'))}
    else data=JSON.parse(await file.text());
  }catch(_){toast('ไฟล์นี้เปิดไม่ได้ ใช้ไฟล์สำรองจากสมุดสุขภาพหรือสมุดใจนะ');return}
  const inc=(data&&Array.isArray(data.labs)?data.labs:[]).filter(validLab);
  const ld=data&&data.labdef;
  if(!inc.length){toast(data&&data.app==='samudjai'?'ไฟล์สำรองของสมุดใจไฟล์นี้ไม่มีผลตรวจ':'ไม่พบผลตรวจในไฟล์นี้');return}
  const lm=new Map(L.map(r=>[r.id,r])),put=[];let added=0,updated=0;
  for(const r of inc){const x=cleanLab(r),old=lm.get(x.id);if(!old){lm.set(x.id,x);put.push(x);added++}else if(x.u>(old.u||0)){lm.set(x.id,x);put.push(x);updated++}}
  if(ld&&typeof ld==='object'){const ks=new Set((LDEF.cu||[]).map(c=>c.k));LDEF.cu=[...(LDEF.cu||[]),...(Array.isArray(ld.cu)?ld.cu:[]).filter(c=>c&&typeof c.k==='string'&&typeof c.n==='string'&&!ks.has(c.k)).map(c=>({k:c.k,n:c.n,u:String(c.u||'')}))];
    if(ld.th&&typeof ld.th==='object'&&(+ld.u||0)>(LDEF.u||0)){const th={};for(const k in ld.th){const o=ld.th[k];if(o&&typeof o==='object')th[k]={hi:o.hi==null||!isFinite(+o.hi)?null:+o.hi,lo:o.lo==null||!isFinite(+o.lo)?null:+o.lo}}LDEF.th=Object.assign({},LDEF.th,th);LDEF.u=+ld.u}
    DB.setMeta('labdef',LDEF).catch(()=>{})}
  try{await DB.putIn('labs',put)}catch(_){toast('นำเข้าไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม');return}
  L=[...lm.values()];renderAll();bkInfo();
  toast(added||updated?`นำเข้าแล้ว เพิ่มใหม่ ${added} ครั้ง${updated?` อัปเดต ${updated} ครั้ง`:''}`:'ทุกผลตรวจในไฟล์มีอยู่แล้ว ไม่มีอะไรซ้ำ');
}
$('bkJson').onclick=()=>exportJson().catch(()=>toast('สำรองไม่สำเร็จ ลองอีกครั้ง'));
$('imBtn').onclick=()=>$('imFile').click();
$('imFile').addEventListener('change',ev=>{const f=ev.target.files[0];ev.target.value='';if(f)importFile(f)});

/* ---------- navigation ---------- */
const SCR=['labs','labi','lab','more'];
const NAVOF={labi:'labs',lab:'labs'};
function show(v){
  if(curScr==='lab'&&v!=='lab'){flushDraft();if(ldraft)toast('เก็บที่จดไว้ให้แล้ว แตะผลตรวจเดิมหรือกด + เพื่อจดต่อ')}
  curScr=v;
  const sv=v==='lab',fab=$('fab');fab.textContent=sv?'บันทึก':'+';fab.classList.toggle('fsave',sv);fab.setAttribute('aria-label',sv?'บันทึก':'จดผลตรวจใหม่');
  SCR.forEach(s=>$('s-'+s).hidden=s!==v);
  document.querySelectorAll('.nav [data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===(NAVOF[v]||v)));
  if(v==='labs')renderLabs();
  if(v==='labi')renderLabItem();
  if(v==='more')bkInfo();
  $('s-'+v).scrollTop=0;
}
document.addEventListener('click',ev=>{
  const T=ev.target;
  if(T.closest('#fab')){curScr==='lab'?saveLab():openLab(null);return}
  const g=T.closest('[data-go]');if(g){show(g.dataset.go);return}
  if(T.closest('#lCopy')){copyLabs();return}
  if(labClick(T))return;
});
let tt;function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2600)}
function renderAll(){renderLabs();if(curScr==='labi')renderLabItem()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDraft()});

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
  try{await DB.open();L=(await DB.allOf('labs'))||[];LDEF=Object.assign({cu:[],th:{}},(await DB.getMeta('labdef'))||{});ldraft=(await DB.getMeta('ldraft'))||null}
  catch(_){toast('เปิดที่เก็บข้อมูลไม่ได้ ถ้าใช้โหมดส่วนตัวอยู่ ให้ปิดก่อน')}
  renderAll();
})();
}
