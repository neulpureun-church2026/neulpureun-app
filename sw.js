// 늘푸른교회 앱: 항상 최신 화면을 먼저 받고, 인터넷이 끊기면 저장해 둔 화면을 보여 줍니다.
const C='npc-v3';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||new URL(r.url).pathname.startsWith('/api/'))return;
 const nav=r.mode==='navigate'||/\.(html|js|json|webmanifest)$/.test(new URL(r.url).pathname)||new URL(r.url).pathname==='/';
 e.respondWith(fetch(nav?new Request(r,{cache:'no-store'}):r).then(res=>{const c=res.clone();caches.open(C).then(x=>x.put(r,c));return res}).catch(()=>caches.match(r)))});
