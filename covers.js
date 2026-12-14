/*
 * Recherche des pochettes depuis le navigateur.
 *
 * MusicBrainz sert à retrouver le release-group ou la release.
 * Cover Art Archive sert directement l'image dans le lecteur.
 */
(() => {
  const coverElement = document.querySelector(".radio-player__cover");
  const defaultCover = "assets/default.png";
  const cache = new Map();
  const pending = new Map();

  let currentTrackKey = "";
  let requestId = 0;
  let nextMusicBrainzRequestAt = 0;
  let musicBrainzQueue = Promise.resolve();

  if (!coverElement) return;

  const sleep = ms => new Promise(resolve => window.setTimeout(resolve, ms));

  function escapeLucene(value) {
    return value.replace(/([+\-!(){}\[\]^"~*?:\\/]|&&|\|\|)/g, "\\$1");
  }

  // MusicBrainz demande de ne pas dépasser une requête par seconde.
  // La file protège aussi le cas où deux changements de piste sont rapprochés.
  function waitForMusicBrainzSlot() {
    const request = musicBrainzQueue.then(async () => {
      const delay = Math.max(0, nextMusicBrainzRequestAt - Date.now());
      if (delay > 0) await sleep(delay);
      nextMusicBrainzRequestAt = Date.now() + 1100;
    });

    musicBrainzQueue = request.catch(() => {});
    return request;
  }

  async function searchRecordings(artist, title) {
    await waitForMusicBrainzSlot();

    const query = `recording:"${escapeLucene(title)}" AND artist:"${escapeLucene(artist)}"`;
    const params = new URLSearchParams({
      query,
      fmt: "json",
      limit: "5",
      inc: "releases+release-groups"
    });

    const response = await fetch(
      `https://musicbrainz.org/ws/2/recording/?${params}`,
      { headers: { Accept: "application/json" } }
    );

    if (!response.ok) {
      throw new Error(`MusicBrainz a répondu HTTP ${response.status}`);
    }

    return response.json();
  }

  // Charger une image dans un objet Image permet de vérifier la pochette
  // sans faire de fetch CORS vers Cover Art Archive.
  function imageExists(url) {
    return new Promise(resolve => {
      const image = new Image();
      let settled = false;

      const finish = exists => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve(exists);
      };

      const timeout = window.setTimeout(() => finish(false), 10000);
      image.onload = () => finish(true);
      image.onerror = () => finish(false);
      image.src = url;
    });
  }

  async function findCover(artist, title) {
    const data = await searchRecordings(artist, title);
    const recordings = data.recordings || [];
    const releaseGroupUrls = [];
    const releaseUrls = [];

    for (const recording of recordings) {
      for (const group of recording["release-groups"] || []) {
        if (group.id) {
          releaseGroupUrls.push(
            `https://coverartarchive.org/release-group/${encodeURIComponent(group.id)}/front-500`
          );
        }
      }

      const releases = recording.releases || [];
      const orderedReleases = [
        ...releases.filter(release => release.status === "Official"),
        ...releases.filter(release => release.status !== "Official")
      ];

      for (const release of orderedReleases) {
        if (release.id) {
          releaseUrls.push(
            `https://coverartarchive.org/release/${encodeURIComponent(release.id)}/front`
          );
        }
      }
    }

    // Priorité à la pochette du release-group, puis aux éditions individuelles.
    const candidates = [...new Set([...releaseGroupUrls, ...releaseUrls])];

    for (const url of candidates) {
      if (await imageExists(url)) return url;
    }

    return null;
  }

  async function getCover(artist, title) {
    const cleanArtist = String(artist || "").trim();
    const cleanTitle = String(title || "").trim();
    if (!cleanArtist || !cleanTitle) return null;

    const key = `${cleanArtist.toLocaleLowerCase()}\u0000${cleanTitle.toLocaleLowerCase()}`;

    if (cache.has(key)) return cache.get(key);
    if (pending.has(key)) return pending.get(key);

    const lookup = findCover(cleanArtist, cleanTitle)
      .then(coverUrl => {
        cache.set(key, coverUrl);
        return coverUrl;
      })
      .finally(() => pending.delete(key));

    pending.set(key, lookup);
    return lookup;
  }

  // Rend la fonction disponible pour les autres scripts et pour les tests.
  window.getCover = getCover;

  window.addEventListener("radio:metadata", async event => {
    const { artist, title, trackKey } = event.detail || {};
    if (!artist || !title || !trackKey || trackKey === currentTrackKey) return;

    currentTrackKey = trackKey;
    const thisRequest = ++requestId;
    coverElement.src = defaultCover;

    try {
      const coverUrl = await getCover(artist, title);
      if (thisRequest !== requestId) return;
      coverElement.src = coverUrl || defaultCover;
    } catch (error) {
      console.warn("Recherche MusicBrainz impossible :", error);
      if (thisRequest === requestId) coverElement.src = defaultCover;
    }
  });

  coverElement.addEventListener("error", () => {
    if (!coverElement.src.endsWith(defaultCover)) {
      coverElement.src = defaultCover;
    }
  });
})();
