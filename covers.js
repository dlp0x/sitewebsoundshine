/*
 * Recherche des pochettes avec MusicBrainz et Cover Art Archive.
 *
 * Icecast fournit l'artiste et le titre. MusicBrainz sert à identifier
 * l'enregistrement, puis Cover Art Archive fournit la pochette.
 * La recherche est faite uniquement lors d'un changement de piste.
 */
(() => {
  const coverElement = document.querySelector(".radio-player__cover");
  const defaultCover = "assets/default.png";
  const cache = new Map();
  let currentTrackKey = "";
  let requestId = 0;
  let lastMusicBrainzRequest = 0;

  if (!coverElement) return;

  function wait(ms) {
    return new Promise(resolve => window.setTimeout(resolve, ms));
  }

  async function searchRecording(artist, title) {
    // MusicBrainz demande de ne pas dépasser une requête par seconde.
    const elapsed = Date.now() - lastMusicBrainzRequest;
    if (elapsed < 1100) await wait(1100 - elapsed);
    lastMusicBrainzRequest = Date.now();

    const query = `recording:"${title}" AND artist:"${artist}"`;
    const params = new URLSearchParams({
      query,
      fmt: "json",
      limit: "5"
    });

    const response = await fetch(
      `https://musicbrainz.org/ws/2/recording/?${params}`,
      { headers: { Accept: "application/json" } }
    );

    if (!response.ok) {
      throw new Error(`MusicBrainz a répondu HTTP ${response.status}`);
    }

    const data = await response.json();
    const recordings = data.recordings || [];
    if (!recordings.length) return "";

    // Les résultats sont classés par pertinence par MusicBrainz.
    const recording = recordings[0];
    const releases = recording.releases || [];
    if (!releases.length) return "";

    // On privilégie une sortie officielle lorsqu'elle est disponible.
    const release = releases.find(item => item.status === "Official") || releases[0];
    const releaseGroupId = release["release-group"]?.id;

    if (releaseGroupId) {
      return `https://coverartarchive.org/release-group/${releaseGroupId}/front-250`;
    }

    if (release.id) {
      return `https://coverartarchive.org/release/${release.id}/front-250`;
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
      const coverUrl = await searchRecording(artist, title);
      if (thisRequest !== requestId) return;

      cache.set(trackKey, coverUrl);
      coverElement.src = coverUrl || defaultCover;
    } catch (error) {
      console.warn("Recherche de pochette MusicBrainz impossible :", error);
      if (thisRequest === requestId) coverElement.src = defaultCover;
    }
  });

  coverElement.addEventListener("error", () => {
    if (!coverElement.src.endsWith(defaultCover)) {
      coverElement.src = defaultCover;
    }
  });
})();
