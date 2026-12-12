const audio=document.querySelector("#radio-audio");
const playButton=document.querySelector("#player-play");
const playIcon=playButton?.querySelector("i");
const volumeSlider=document.querySelector("#player-volume");
const muteButton=document.querySelector("#player-mute");
const muteIcon=muteButton?.querySelector("i");

if(audio&&playButton&&volumeSlider&&muteButton){
  audio.volume=Number(volumeSlider.value);
  function updatePlaybackUI(){
    const playing=!audio.paused;
    playButton.setAttribute("aria-label",playing?"Mettre la radio en pause":"Écouter soundSHINE Radio");
    playButton.setAttribute("aria-pressed",String(playing));
    if(playIcon)playIcon.className=playing?"fa-solid fa-pause":"fa-solid fa-play";
  }
  function updateVolumeUI(){
    const muted=audio.muted||audio.volume===0;
    muteButton.setAttribute("aria-label",muted?"Activer le son":"Couper le son");
    muteButton.setAttribute("aria-pressed",String(muted));
    if(muteIcon)muteIcon.className=muted?"fa-solid fa-volume-xmark":audio.volume<.5?"fa-solid fa-volume-low":"fa-solid fa-volume-high";
  }
  playButton.addEventListener("click",async()=>{
    if(audio.paused){
      playButton.disabled=true;
      try{await audio.play()}catch(error){console.error("Impossible de démarrer le flux soundSHINE :",error)}
      finally{playButton.disabled=false;updatePlaybackUI()}
    }else audio.pause();
  });
  volumeSlider.addEventListener("input",()=>{
    audio.volume=Number(volumeSlider.value);audio.muted=audio.volume===0;updateVolumeUI();
  });
  muteButton.addEventListener("click",()=>{audio.muted=!audio.muted;updateVolumeUI()});
  audio.addEventListener("play",updatePlaybackUI);
  audio.addEventListener("pause",updatePlaybackUI);
  audio.addEventListener("volumechange",updateVolumeUI);
  updatePlaybackUI();updateVolumeUI();
}