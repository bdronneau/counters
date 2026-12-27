const LIVE = "compteur";
const STAGED = "compteur-staged";
const ASSETS = ["./", "style.css", "app.js", "rules.js", "share.js", "image.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];

const withoutIndex = (url) => url.replace(/\/index\.html$/, "/");

async function download(asset) {
  const response = await fetch(asset, { cache: "no-cache" });
  const expected = new URL(asset, self.location).href;
  // A redirect elsewhere is a login or error page, not the app.
  if (!response.ok || withoutIndex(response.url) !== expected) throw new Error(`${asset}: ${response.status} ${response.url}`);
  // Rebuilt because browsers refuse a redirected response for a navigation.
  return new Response(await response.blob(), { headers: response.headers });
}

async function putAll(name, responses) {
  const cache = await caches.open(name);
  await Promise.all(ASSETS.map((asset, index) => cache.put(asset, responses[index])));
}

/** Stores a new version next to the live one, only once every file has arrived. */
async function stage() {
  const responses = await Promise.all(ASSETS.map(download));
  await caches.delete(STAGED);
  await putAll(STAGED, responses);
}

/** Makes a complete staged version live. The staged copy goes last, so an interrupted run is redone. */
async function promote() {
  if (!(await caches.has(STAGED))) return;
  const staged = await caches.open(STAGED);
  const responses = await Promise.all(ASSETS.map((asset) => staged.match(asset)));
  if (responses.includes(undefined)) return;
  await putAll(LIVE, responses);
  await caches.delete(STAGED);
}

const fromLive = async (url) => (await caches.open(LIVE)).match(url);

self.addEventListener("install", (event) => {
  event.waitUntil(stage());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Versions only change on a navigation, so a page never mixes files from two of them.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode !== "navigate") {
    event.respondWith(fromLive(request.url).then((cached) => cached ?? fetch(request)));
    return;
  }

  const page = promote()
    .catch(() => {})
    .then(() => fromLive("./"))
    .then((cached) => cached ?? fetch(request));
  event.respondWith(page);
  event.waitUntil(page.then(stage).catch(() => {}));
});
