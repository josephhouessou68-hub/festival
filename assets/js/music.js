const TRACKS = [
  { title: "Midnight Concrete", src: "/assets/audio/midnight-concrete.mp3", start: 0, end: 169.5 }
];

const MAX_VOLUME = 0.5;
const FADE_SECONDS = 1;
const MUTE_KEY = "mfb-music-muted-v2";

const audio = new Audio();
audio.preload = "none";
audio.volume = 0;

let currentTrack = null;
let lastTrack = null;
let nextTrack = null;
let started = false;
let gestureArmed = false;
let pausedByVisibility = false;
let frameId = 0;
let allFailedWarned = false;
let cleanupAttempt = null;
const failed = new Set();

let muted = false;
try {
  muted = window.localStorage.getItem(MUTE_KEY) === "1";
} catch (error) {
  muted = false;
}
audio.muted = muted;

const preload = (track) => {
  if (!track || typeof fetch !== "function" || (currentTrack && track.src === currentTrack.src)) {
    return;
  }
  fetch(track.src, { cache: "force-cache" }).catch(() => {});
};

const pickRandomTrack = (exclude) => {
  const available = TRACKS.filter((track) => !failed.has(track.src) && track !== exclude);

  if (available.length === 0) {
    const fallback = TRACKS.filter((track) => !failed.has(track.src));
    return fallback.length > 0 ? fallback[Math.floor(Math.random() * fallback.length)] : null;
  }

  return available[Math.floor(Math.random() * available.length)];
};

const preloadNext = () => {
  nextTrack = pickRandomTrack(currentTrack);
  preload(nextTrack);
};

const muteButton = document.createElement("button");
muteButton.type = "button";
muteButton.className = "music-mute";
muteButton.innerHTML = `
  <svg class="music-mute__on" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"></path>
    <path d="M15.6 9a4.2 4.2 0 0 1 0 6M18.3 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
  </svg>
  <svg class="music-mute__off" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"></path>
    <path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
  </svg>
`;
document.body.appendChild(muteButton);

const iconOn = muteButton.querySelector(".music-mute__on");
const iconOff = muteButton.querySelector(".music-mute__off");

const positionButton = () => {
  const cta = document.querySelector(".nav-cta");
  const toggle = document.querySelector(".nav-toggle");
  const anchor = cta && cta.offsetParent !== null ? cta : (toggle && toggle.offsetParent !== null ? toggle : null);

  if (!anchor) {
    muteButton.style.left = "auto";
    muteButton.style.right = "16px";
    muteButton.style.top = "16px";
    return;
  }

  const rect = anchor.getBoundingClientRect();
  const size = muteButton.offsetWidth || 44;
  const gap = 8;
  const left = Math.max(8, rect.left - size - gap);
  const top = Math.max(8, rect.top + (rect.height - size) / 2);

  muteButton.style.left = `${left}px`;
  muteButton.style.top = `${top}px`;
  muteButton.style.right = "auto";
};

let positionFrame = 0;
const schedulePosition = () => {
  if (positionFrame) {
    return;
  }
  positionFrame = window.requestAnimationFrame(() => {
    positionFrame = 0;
    positionButton();
  });
};

const updateButton = () => {
  const isMuted = audio.muted;

  muteButton.classList.toggle("is-muted", isMuted);
  // Une seule icône à la fois : haut-parleur avec ondes (son actif) ou haut-parleur barré (muet).
  iconOn.style.display = isMuted ? "none" : "block";
  iconOff.style.display = isMuted ? "block" : "none";
  muteButton.setAttribute("aria-pressed", isMuted ? "true" : "false");
  muteButton.setAttribute("aria-label", isMuted ? "Activer le son" : "Couper le son");
};

muteButton.addEventListener("click", () => {
  if (!started) {
    audio.muted = false;
    try {
      window.localStorage.setItem(MUTE_KEY, "0");
    } catch (error) {
      // localStorage indisponible : le bouton reste fonctionnel pour la session.
    }
    updateButton();
    boot();
    onGesture();
    return;
  }

  audio.muted = !audio.muted;
  try {
    window.localStorage.setItem(MUTE_KEY, audio.muted ? "1" : "0");
  } catch (error) {
    // localStorage indisponible : le bouton reste fonctionnel pour la session.
  }
  updateButton();
});

const applyVolume = () => {
  if (!currentTrack) {
    return;
  }

  const time = audio.currentTime;
  const start = currentTrack.start;
  const end = currentTrack.end;
  const fadeInEnd = start + FADE_SECONDS;
  const fadeOutStart = end - FADE_SECONDS;
  let volume = MAX_VOLUME;

  if (time < fadeInEnd) {
    volume = ((time - start) / FADE_SECONDS) * MAX_VOLUME;
  } else if (time > fadeOutStart) {
    volume = ((end - time) / FADE_SECONDS) * MAX_VOLUME;
  }

  audio.volume = Math.max(0, Math.min(MAX_VOLUME, volume));
};

const startTicking = () => {
  if (frameId) {
    return;
  }
  frameId = window.requestAnimationFrame(tick);
};

const stopTicking = () => {
  if (frameId) {
    window.cancelAnimationFrame(frameId);
    frameId = 0;
  }
};

const tick = () => {
  frameId = 0;

  if (!currentTrack || audio.paused || audio.ended) {
    updateButton();
    return;
  }

  applyVolume();

  if (audio.currentTime >= currentTrack.end - 0.02) {
    advance();
    return;
  }

  frameId = window.requestAnimationFrame(tick);
};

const playTrack = (track) => {
  currentTrack = track;
  allFailedWarned = false;
  audio.pause();
  audio.volume = 0;

  if (cleanupAttempt) {
    cleanupAttempt();
    cleanupAttempt = null;
  }

  const absoluteSrc = new URL(track.src, document.baseURI).href;
  if (audio.src !== absoluteSrc) {
    audio.src = track.src;
  }

  let finished = false;

  const cleanup = () => {
    audio.removeEventListener("loadedmetadata", attempt);
    audio.removeEventListener("loadeddata", attempt);
    audio.removeEventListener("canplay", attempt);
    audio.removeEventListener("canplaythrough", attempt);
    audio.removeEventListener("progress", attempt);
  };

  const isSeekableTo = (target) => {
    try {
      for (let i = 0; i < audio.seekable.length; i += 1) {
        if (audio.seekable.start(i) <= target && target <= audio.seekable.end(i)) {
          return true;
        }
      }
    } catch (error) {
      return false;
    }
    return false;
  };

  const attempt = () => {
    if (currentTrack !== track || finished) {
      cleanup();
      return;
    }

    const target = track.start;

    if (target > 0 && !isSeekableTo(target) && audio.readyState < 3) {
      return;
    }

    try {
      audio.currentTime = target;
    } catch (error) {
      return;
    }

    if (Math.abs(audio.currentTime - target) > 0.75) {
      return;
    }

    finished = true;
    cleanup();
    cleanupAttempt = null;
    audio.volume = 0;

    const playback = audio.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch((error) => {
        if (error && error.name === "NotAllowedError") {
          started = false;
          currentTrack = null;
          armGesture();
          updateButton();
        }
      });
    }

    updateButton();
    preloadNext();
  };

  cleanupAttempt = cleanup;

  audio.addEventListener("loadedmetadata", attempt);
  audio.addEventListener("loadeddata", attempt);
  audio.addEventListener("canplay", attempt);
  audio.addEventListener("canplaythrough", attempt);
  audio.addEventListener("progress", attempt);

  if (audio.readyState >= 1) {
    attempt();
  }

  const playback = audio.play();
  if (playback && typeof playback.catch === "function") {
    playback.catch(() => {});
  }
};

const advance = () => {
  if (!started) {
    return;
  }

  const track = nextTrack && !failed.has(nextTrack.src) ? nextTrack : pickRandomTrack(lastTrack);
  nextTrack = null;

  if (!track) {
    if (!allFailedWarned) {
      allFailedWarned = true;
      console.warn("Aucun fichier audio disponible pour la musique de fond.");
    }
    currentTrack = null;
    audio.pause();
    updateButton();
    return;
  }

  lastTrack = track;
  playTrack(track);
};

// Safari/iOS : seuls click, touchend et keydown débloquent le son (pas touchstart/pointerdown).
const GESTURES = ["click", "touchend", "pointerup", "keydown"];

const onGesture = () => {
  if (!gestureArmed) {
    return;
  }

  started = true;

  // Les écouteurs restent actifs tant que le son ne joue pas vraiment (voir l'événement "playing").
  if (currentTrack && audio.paused) {
    const playback = audio.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(() => {});
    }
    updateButton();
    return;
  }

  if (!currentTrack) {
    advance();
  }
};

audio.addEventListener("playing", () => {
  gestureArmed = false;
  GESTURES.forEach((name) => document.removeEventListener(name, onGesture));
});

const armGesture = () => {
  if (gestureArmed) {
    return;
  }

  gestureArmed = true;
  GESTURES.forEach((name) => document.addEventListener(name, onGesture, { passive: true }));
};

audio.addEventListener("error", () => {
  if (!currentTrack) {
    return;
  }

  if (cleanupAttempt) {
    cleanupAttempt();
    cleanupAttempt = null;
  }

  const track = currentTrack;
  failed.add(track.src);
  console.warn(`Musique introuvable, passage au suivant : ${track.src}`);
  currentTrack = null;
  audio.pause();

  if (started) {
    advance();
  } else {
    updateButton();
  }
});

audio.addEventListener("ended", () => {
  if (started) {
    advance();
  }
});

audio.addEventListener("play", () => {
  startTicking();
  updateButton();
});

audio.addEventListener("pause", () => {
  stopTicking();
  updateButton();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (!audio.paused) {
      pausedByVisibility = true;
      audio.pause();
    }
    updateButton();
    return;
  }

  if (!started) {
    updateButton();
    return;
  }

  if (pausedByVisibility) {
    pausedByVisibility = false;

    if (!currentTrack) {
      advance();
    } else if (audio.currentTime >= currentTrack.end - 0.02) {
      advance();
    } else {
      const playback = audio.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch(() => {});
      }
    }
  }

  updateButton();
});

window.addEventListener("resize", schedulePosition);
window.addEventListener("orientationchange", schedulePosition);
window.addEventListener("load", positionButton);

// Lecture automatique à l'arrivée et à chaque rechargement. Si le navigateur la bloque,
// la musique démarre dès le premier geste (toucher, clic, touche).
// Le téléchargement de la piste est différé après le chargement de la page (ou au premier geste)
// pour ne pas concurrencer les ressources critiques (images, polices, vidéo du héros).
let booted = false;
const boot = () => {
  if (booted) {
    return;
  }
  booted = true;
  started = true;
  advance();
};

const bootOnGesture = () => boot();
GESTURES.forEach((name) =>
  document.addEventListener(name, bootOnGesture, { passive: true, capture: true, once: true })
);

const scheduleBoot = () => {
  if (document.readyState === "complete") {
    boot();
  } else {
    window.addEventListener("load", boot, { once: true });
  }
};

scheduleBoot();

window.addEventListener("pageshow", (event) => {
  if (event.persisted && !started && !gestureArmed) {
    boot();
  }
});
updateButton();
positionButton();
