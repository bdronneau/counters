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

async function sameBody(response, cached) {
  if (!cached) return false;
  const [fresh, current] = (await Promise.all([response.clone().arrayBuffer(), cached.arrayBuffer()])).map((buffer) => new Uint8Array(buffer));
  return fresh.length === current.length && fresh.every((byte, index) => byte === current[index]);
}

/** Stores a new version next to the live one, only once every file has arrived, and tells the open pages. */
async function stage() {
  const live = await caches.open(LIVE);
  const firstVisit = !(await live.match("./"));
  const responses = await Promise.all(ASSETS.map(download));
  const same = await Promise.all(ASSETS.map(async (asset, index) => sameBody(responses[index], await live.match(asset))));
  await caches.delete(STAGED);
  if (!same.includes(false)) return;
  await putAll(STAGED, responses);
  // On a first visit the page already runs this version.
  if (firstVisit) return promote();
  for (const client of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) client.postMessage("update-ready");
}

let staging;

/** Runs one check at a time: two of them would overwrite each other's staged files. */
function checkForUpdate() {
  staging ??= stage().finally(() => {
    staging = undefined;
  });
  return staging;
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
  event.waitUntil(checkForUpdate());
  self.skipWaiting();
});

self.addEventListener("message", (event) => {
  if (event.data === "check-update") event.waitUntil(checkForUpdate().catch(() => {}));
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
  event.waitUntil(page.then(checkForUpdate).catch(() => {}));
});
