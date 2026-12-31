// 늘푸른교회 앱: 항상 서버에 새 화면이 있는지 먼저 묻고(바뀌지 않았으면 다시 받지 않아요), 인터넷이 끊기면 저장해 둔 화면을 보여 줍니다.
const C='npc-v5';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||new URL(r.url).pathname.startsWith('/api/')||/\.mp4$/.test(new URL(r.url).pathname))return;
 const nav=r.mode==='navigate'||/\.(html|js|json|webmanifest)$/.test(new URL(r.url).pathname)||new URL(r.url).pathname==='/';
 e.respondWith(fetch(nav?new Request(r,{cache:'no-cache'}):r).then(res=>{const c=res.clone();caches.open(C).then(x=>x.put(r,c));return res}).catch(()=>caches.match(r)))});
// 예배 알림 받기
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:'늘푸른교회',body:e.data&&e.data.text()}}
 e.waitUntil(self.registration.showNotification(d.title||'늘푸른교회',{body:d.body||'',icon:'icon-v3-192.png',badge:'icon-v3-192.png',tag:d.tag||'npc',renotify:!d.silent,silent:!!d.silent,data:{url:d.url||'./index.html#app'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const u=new URL((e.notification.data&&e.notification.data.url)||'./index.html#app',self.registration.scope).href;
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if(c.url.startsWith(self.registration.scope)&&'focus' in c){c.navigate&&c.navigate(u).catch(()=>{});return c.focus()}}return clients.openWindow(u)}))});
