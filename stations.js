/*
 * Configuration des stations soundSHINE.
 *
 * Pour ajouter une station :
 * 1. Copier une entrée.
 * 2. Donner un identifiant unique.
 * 3. Indiquer son URL de flux et son mountpoint Icecast exact.
 *
 * Le endpoint Icecast est commun à toutes les stations.
 */
window.RADIO_CONFIG = {
  metadataUrl: "http://listen.soundshineradio.com:8439/status-json.xsl",
  metadataRefreshMs: 15000,
  lastFmApiKey: "YOUR_LASTFM_API_KEY",
  defaultStation: "main",

  stations: {
    main: {
      name: "soundSHINE Radio",
      streamUrl: "https://listen.soundshineradio.com/stream",
      mount: "/stream"
    }

    // Ajouter EDM, 80's, etc. ici lorsque leurs mountpoints exacts
    // seront confirmés. Exemple :
    // ,
    // edm: {
    //   name: "soundSHINE EDM",
    //   streamUrl: "https://listen.soundshineradio.com/MOUNTPOINT",
    //   mount: "/MOUNTPOINT"
    // }
  }
};
