// Serves saved files first, so the app opens offline. The page decides when to update.
const STORE='hud-app';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!='GET'||u.searchParams.has('fresh')||r.cache=='reload')return;
const page=r.mode=='navigate'&&u.origin==location.origin&&(u.pathname.endsWith('/')||u.pathname.endsWith('/index.html'));
const lib=u.hostname=='cdn.jsdelivr.net';if(u.origin!=location.origin&&!lib)return;
e.respondWith((async()=>{const c=await caches.open(STORE),hit=await c.match(page?new URL('./',self.registration.scope).href:r.url);return hit||fetch(r)})())});
