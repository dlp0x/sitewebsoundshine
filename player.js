const audio = document.querySelector("#radio-audio");
const playButton = document.querySelector("#player-play");
const playIcon = playButton?.querySelector("i");
const volumeSlider = document.querySelector("#player-volume");
const muteButton = document.querySelector("#player-mute");
const muteIcon = muteButton?.querySelector("i");
const artistElement = document.querySelector(".radio-player__artist");
const titleElement = document.querySelector(".radio-player__title");

const radioConfig = window.RADIO_CONFIG;
let currentStationId = radioConfig?.defaultStation || "main";

if (audio && playButton && volumeSlider && muteButton && radioConfig) {
  audio.volume = Number(volumeSlider.value);

  function updatePlaybackUI() {
    const playing = !audio.paused;
    playButton.setAttribute(
      "aria-label",
      playing ? "Mettre la radio en pause" : "Écouter soundSHINE Radio"
    );
    playButton.setAttribute("aria-pressed", String(playing));
    if (playIcon) {
      playIcon.className = playing
        ? "fa-solid fa-pause"
        : "fa-solid fa-play";
    }
  }

  function updateVolumeUI() {
    const muted = audio.muted || audio.volume === 0;
    muteButton.setAttribute(
      "aria-label",
      muted ? "Activer le son" : "Couper le son"
    );
    muteButton.setAttribute("aria-pressed", String(muted));
    if (muteIcon) {
      muteIcon.className = muted
        ? "fa-solid fa-volume-xmark"
        : audio.volume < 0.5
          ? "fa-solid fa-volume-low"
          : "fa-solid fa-volume-high";
    }
  }

  /*
   * Point d'entrée pour changer de station.
   * Le sélecteur visuel pourra appeler cette fonction plus tard.
   */
  async function setRadioStation(stationId) {
    const station = radioConfig.stations[stationId];
    if (!station || stationId === currentStationId) return;

    const wasPlaying = !audio.paused;
    currentStationId = stationId;

    if (artistElement) artistElement.textContent = station.name;
    if (titleElement) titleElement.textContent = "Chargement…";

    audio.pause();
    audio.src = station.streamUrl;
    audio.load();

    window.RadioMetadata?.start(station);

    if (wasPlaying) {
      try {
        await audio.play();
      } catch (error) {
        console.error("Impossible de démarrer la station :", error);
      }
    }

    updatePlaybackUI();
  }

  window.setRadioStation = setRadioStation;

  playButton.addEventListener("click", async () => {
    if (audio.paused) {
      playButton.disabled = true;
      try {
        await audio.play();
      } catch (error) {
        console.error("Impossible de démarrer le flux soundSHINE :", error);
      } finally {
        playButton.disabled = false;
        updatePlaybackUI();
      }
    } else {
      audio.pause();
    }
  });

  volumeSlider.addEventListener("input", () => {
    audio.volume = Number(volumeSlider.value);
    audio.muted = audio.volume === 0;
    updateVolumeUI();
  });

  muteButton.addEventListener("click", () => {
    audio.muted = !audio.muted;
    updateVolumeUI();
  });

  window.addEventListener("radio:metadata", event => {
    const { artist, title } = event.detail;
    if (artistElement) artistElement.textContent = artist;
    if (titleElement) titleElement.textContent = title;
  });

  audio.addEventListener("play", updatePlaybackUI);
  audio.addEventListener("pause", updatePlaybackUI);
  audio.addEventListener("volumechange", updateVolumeUI);

  // Initialisation sur la station par défaut.
  const initialStation = radioConfig.stations[currentStationId];
  if (initialStation) {
    audio.src = initialStation.streamUrl;
    window.RadioMetadata?.start(initialStation);
    if (artistElement) artistElement.textContent = initialStation.name;
  }

  updatePlaybackUI();
  updateVolumeUI();
}
