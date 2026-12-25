/* Bei jeder Änderung an der App die Nummer erhöhen, damit Geräte die neue Version laden. */
const CACHE='messtagebuch-v12';
const DATEIEN=['./','index.html','style.css','app.js','jspdf.umd.min.js','manifest.webmanifest','rechtliches.html','icon-180.png','icon-192.png','icon-512.png','figtree-400.woff2','figtree-600.woff2','figtree-800.woff2'];
/* Neue Version sofort übernehmen, die Seite lädt sich danach selbst neu */
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(DATEIEN.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('messtagebuch-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='jetzt')self.skipWaiting()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 /* Nachrichten: zuerst frisch laden, offline die letzten zeigen */
 if(new URL(e.request.url).pathname.endsWith('/news.json')){e.respondWith(caches.open(CACHE).then(c=>fetch(e.request).then(r=>{if(r.ok)c.put('news.json',r.clone());return r}).catch(()=>c.match('news.json').then(r=>r||Response.error()))));return}
 e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
