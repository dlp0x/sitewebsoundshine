/*
 * Lecture des métadonnées Icecast.
 *
 * Le serveur expose un seul endpoint JSON. On sélectionne ensuite
 * la source correspondant au mountpoint de la station active.
 */
(() => {
  const config = window.RADIO_CONFIG;
  let timer = null;
  let activeStation = null;
  let requestInProgress = false;
  let lastTrackKey = "";

  function getSources(payload) {
    const sources = payload?.icestats?.source;
    if (!sources) return [];
    return Array.isArray(sources) ? sources : [sources];
  }

  function getMountFromSource(source) {
    if (!source?.listenurl) return "";
    try {
      return new URL(source.listenurl).pathname.replace(/\/$/, "") || "/";
    } catch {
      return "";
    }
  }

  function findStationSource(payload, station) {
    return getSources(payload).find(source =>
      getMountFromSource(source) === station.mount
    ) || null;
  }

  function parseTrackTitle(rawTitle) {
    const title = String(rawTitle || "").trim();
    if (!title) return { artist: "", title: "" };

    // Icecast fournit généralement "Artiste - Titre".
    const separator = title.indexOf(" - ");
    if (separator === -1) {
      return { artist: "", title };
    }

    return {
      artist: title.slice(0, separator).trim(),
      title: title.slice(separator + 3).trim()
    };
  }

  async function refresh() {
    if (!activeStation || requestInProgress) return;
    requestInProgress = true;

    try {
      const response = await fetch(config.metadataUrl, {
        cache: "no-store"
      });
      if (!response.ok) {
        throw new Error(`Icecast a répondu HTTP ${response.status}`);
      }

      const payload = await response.json();
      const source = findStationSource(payload, activeStation);
      if (!source) {
        window.dispatchEvent(new CustomEvent("radio:metadata", {
          detail: {
            station: activeStation,
            artist: activeStation.name,
            title: "En attente des métadonnées…",
            trackKey: ""
          }
        }));
        return;
      }

      const track = parseTrackTitle(source.title);
      const artist = track.artist || activeStation.name;
      const title = track.title || "En ondes";
      const trackKey = `${activeStation.mount}| ${artist}| ${title}`;

      if (trackKey !== lastTrackKey) {
        lastTrackKey = trackKey;
        window.dispatchEvent(new CustomEvent("radio:metadata", {
          detail: { station: activeStation, artist, title, trackKey }
        }));
      }
    } catch (error) {
      console.warn("Lecture des métadonnées Icecast impossible :", error);
    } finally {
      requestInProgress = false;
    }
  }

  function start(station) {
    stop();
    activeStation = station;
    lastTrackKey = "";
    refresh();
    timer = window.setInterval(refresh, config.metadataRefreshMs);
  }

  function stop() {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
    activeStation = null;
    lastTrackKey = "";
  }

  window.RadioMetadata = { start, stop, refresh };
})();
