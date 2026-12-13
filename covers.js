/*
 * Recherche des pochettes avec Last.fm.
 *
 * La recherche est déclenchée uniquement lorsqu'Icecast annonce
 * une nouvelle piste. La clé utilisée ici est une clé API publique.
 */
(() => {
  const config = window.RADIO_CONFIG;
  const coverElement = document.querySelector(".radio-player__cover");
  const defaultCover = "assets/default.png";
  const cache = new Map();
  let currentTrackKey = "";
  let requestId = 0;

  if (!coverElement || !config?.lastFmApiKey) return;

  async function findCover(artist, title) {
    const params = new URLSearchParams({
      method: "track.getInfo",
      artist,
      track: title,
      api_key: config.lastFmApiKey,
      format: "json",
      autocorrect: "1"
    });

    const response = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`);
    if (!response.ok) {
      throw new Error(`Last.fm a répondu HTTP ${response.status}`);
    }

    const data = await response.json();
    if (data.error) {
      throw new Error(data.message || "Erreur Last.fm");
    }

    const images = data.track?.album?.image || [];
    const preferredSizes = ["mega", "extralarge", "large", "medium"];
    for (const size of preferredSizes) {
      const image = images.find(item => item.size === size && item["#text"]);
      if (image) return image["#text"];
    }

    return "";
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
      console.warn("Recherche de pochette Last.fm impossible :", error);
      if (thisRequest === requestId) coverElement.src = defaultCover;
    }
  });

  coverElement.addEventListener("error", () => {
    if (!coverElement.src.endsWith(defaultCover)) {
      coverElement.src = defaultCover;
    }
  });
})();
