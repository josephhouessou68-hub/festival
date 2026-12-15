const HERO_CLIPS = [
  "assets/video/hero-web.mp4",
  "assets/video/hero3-web.mp4"
];

const heroVideo = document.querySelector("[data-hero-playlist]");

if (heroVideo && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let clipIndex = 0;
  let switching = false;

  heroVideo.style.transition = "opacity 600ms ease";

  const play = () => {
    const playback = heroVideo.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(() => {});
    }
  };

  const switchClip = () => {
    if (switching) {
      return;
    }

    switching = true;
    heroVideo.style.opacity = "0";

    window.setTimeout(() => {
      clipIndex = (clipIndex + 1) % HERO_CLIPS.length;
      heroVideo.src = HERO_CLIPS[clipIndex];
      heroVideo.load();

      const reveal = () => {
        heroVideo.style.opacity = "1";
        play();
        switching = false;
      };

      const fail = () => {
        heroVideo.style.opacity = "1";
        switching = false;
      };

      if (heroVideo.readyState >= 3) {
        reveal();
      } else {
        heroVideo.addEventListener("canplay", reveal, { once: true });
        heroVideo.addEventListener("error", fail, { once: true });
      }
    }, 600);
  };

  heroVideo.addEventListener("ended", switchClip);
}
