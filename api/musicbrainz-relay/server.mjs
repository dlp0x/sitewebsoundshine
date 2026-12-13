/*
 * Relais MusicBrainz / Cover Art Archive pour soundSHINE.
 *
 * Node.js 18+ (fetch natif), aucune dépendance externe.
 * Le serveur écoute uniquement sur localhost; Nginx expose /api/cover.
 */

import http from "node:http";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";
const APP_ORIGIN = process.env.APP_ORIGIN || "https://soundshineradio.com";
const USER_AGENT =
  process.env.MUSICBRAINZ_USER_AGENT ||
  "soundSHINE Radio Cover Lookup/1.0 (https://soundshineradio.com)";
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 2000;
const cache = new Map();
const pending = new Map();

let nextMusicBrainzRequestAt = 0;
let musicBrainzQueue = Promise.resolve();

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function withMusicBrainzRateLimit(task) {
  const run = musicBrainzQueue.then(async () => {
    const delay = Math.max(0, nextMusicBrainzRequestAt - Date.now());
    if (delay) await sleep(delay);
    nextMusicBrainzRequestAt = Date.now() + 1100;
    return task();
  });

  musicBrainzQueue = run.catch(() => {});
  return run;
}

function escapeLucene(value) {
  return value.replace(/([+\-!(){}\[\]^"~*?:\\/]|&&|\|\|)/g, "\\$1");
}

function sendJson(response, status, payload, origin) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...(origin ? {
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin"
    } : {})
  });
  response.end(JSON.stringify(payload));
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT
    },
    signal: AbortSignal.timeout(12000)
  });

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Service musical HTTP ${response.status}`);
  }
  return response.json();
}

async function findArchiveFront(endpoint, mbid) {
  const imageUrl =
    `https://coverartarchive.org/${endpoint}/${encodeURIComponent(mbid)}/front-500`;

  // HEAD vérifie qu'une pochette existe sans télécharger le JSON ni l'image.
  // Le navigateur suivra ensuite la redirection vers le fichier image.
  const response = await fetch(imageUrl, {
    method: "HEAD",
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(12000)
  });

  if (response.status === 404) return "";
  if (!response.ok) {
    throw new Error(`Cover Art Archive HTTP ${response.status}`);
  }

  return imageUrl;
}

async function findReleaseGroupCover(releaseGroupId) {
  return findArchiveFront("release-group", releaseGroupId);
}

async function findReleaseCover(releaseId) {
  return findArchiveFront("release", releaseId);
}

async function findCover(artist, title) {
  const query = `recording:"${escapeLucene(title)}" AND artist:"${escapeLucene(artist)}"`;
  const params = new URLSearchParams({
    query,
    fmt: "json",
    limit: "5",
    inc: "releases+release-groups"
  });

  const data = await withMusicBrainzRateLimit(() =>
    fetchJson(`https://musicbrainz.org/ws/2/recording/?${params}`)
  );

  for (const recording of data?.recordings || []) {
    // Le Release Group représente l'œuvre, indépendamment de l'édition.
    // On le privilégie pour obtenir une pochette commune aux différentes éditions.
    for (const group of recording["release-groups"] || []) {
      if (!group.id) continue;
      const cover = await findReleaseGroupCover(group.id);
      if (cover) return cover;
    }

    // Repli sur les éditions individuelles si le groupe n'a pas de pochette.
    const releases = recording.releases || [];
    const ordered = [
      ...releases.filter(release => release.status === "Official"),
      ...releases.filter(release => release.status !== "Official")
    ];

    for (const release of ordered) {
      if (!release.id) continue;
      const cover = await findReleaseCover(release.id);
      if (cover) return cover;
    }
  }

  return "";
}

function remember(key, value) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

const server = http.createServer(async (request, response) => {
  const origin = request.headers.origin || "";
  const allowedOrigins = new Set([
    APP_ORIGIN,
    "https://www.soundshineradio.com"
  ]);

  if (origin && !allowedOrigins.has(origin)) {
    sendJson(response, 403, { error: "Origin non autorisée" });
    return;
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": origin || APP_ORIGIN,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    });
    response.end();
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (request.method !== "GET" || url.pathname !== "/api/cover") {
    sendJson(response, 404, { error: "Route introuvable" }, origin);
    return;
  }

  const artist = (url.searchParams.get("artist") || "").trim();
  const title = (url.searchParams.get("title") || "").trim();

  if (!artist || !title || artist.length > 200 || title.length > 200) {
    sendJson(response, 400, { error: "Artiste ou titre invalide" }, origin);
    return;
  }

  const key = `${artist.toLocaleLowerCase()}\u0000${title.toLocaleLowerCase()}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    sendJson(response, 200, { coverUrl: cached.value, cached: true }, origin);
    return;
  }
  if (cached) cache.delete(key);

  try {
    let lookup = pending.get(key);
    if (!lookup) {
      lookup = findCover(artist, title)
        .then(coverUrl => {
          remember(key, coverUrl);
          return coverUrl;
        })
        .finally(() => pending.delete(key));
      pending.set(key, lookup);
    }

    const coverUrl = await lookup;
    sendJson(response, 200, { coverUrl, cached: false }, origin);
  } catch (error) {
    console.error("Recherche de pochette impossible :", error);
    sendJson(response, 502, { error: error.message || "Erreur du service musical" }, origin);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`soundSHINE MusicBrainz relay actif sur http://${HOST}:${PORT}`);
});
