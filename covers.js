/*
 * Recherche des pochettes via le relais soundSHINE.
 *
 * Le relais interroge MusicBrainz et Cover Art Archive côté serveur.
 * Le navigateur ne contacte donc plus directement MusicBrainz.
 */
(() => {
  const coverElement = document.querySelector(".radio-player__cover");
  const defaultCover = "assets/default.png";
  const cache = new Map();
  let currentTrackKey = "";
  let requestId = 0;

  if (!coverElement) return;

  async function findCover(artist, title) {
    const params = new URLSearchParams({ artist, title });
    const response = await fetch(`/api/cover?${params}`, {
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error(`Relais soundSHINE a répondu HTTP ${response.status}`);
    }

    const data = await response.json();
    return data.coverUrl || "";
  }

  window.addEventListener("radio:metadata", async event => {
    const { artist, title, trackKey } = event.detail || {};
    if (!artist || !title || !trackKey || trackKey === currentTrackKey) return;

    currentTrackKey = trackKey;
    const thisRequest = ++requestId;

    if (cache.has(trackKey)) {
      coverElement.src = cache.get(trackKey) || defaultCover;
      return;
    }

    try {
      const coverUrl = await findCover(artist, title);
      if (thisRequest !== requestId) return;

      cache.set(trackKey, coverUrl);
      coverElement.src = coverUrl || defaultCover;
    } catch (error) {
      console.warn("Recherche de pochette impossible :", error);
      if (thisRequest === requestId) coverElement.src = defaultCover;
    }
  });

  coverElement.addEventListener("error", () => {
    if (!coverElement.src.endsWith(defaultCover)) {
      coverElement.src = defaultCover;
    }
  });
})();
