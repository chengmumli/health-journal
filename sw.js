/* สมุดสุขภาพ service worker: works offline, never serves an old version after an update */
const VERSION='1.1.0';
const CACHE='hj-'+VERSION;
const ASSETS=['./','index.html','style.css','app.js','food-data.js','jszip.min.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(u=>new Request(u,{cache:'reload'})))))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('hj-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    if(req.mode==='navigate'){e.respondWith(caches.match('index.html',{cacheName:CACHE}).then(r=>r||fetch(req)));return}
    e.respondWith(caches.match(req,{cacheName:CACHE,ignoreSearch:true}).then(r=>r||fetch(req)));return;
  }
  if(/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    e.respondWith(caches.open('hj-fonts').then(async c=>{const hit=await c.match(req);const net=fetch(req).then(r=>{if(r.ok||r.type==='opaque')c.put(req,r.clone());return r}).catch(()=>hit);return hit||net}));
  }
});
