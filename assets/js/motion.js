// Petites interactions : progression de lecture, retour en haut, décalage des apparitions,
// rebond du compte à rebours, inclinaison légère des billets. Rien si « moins de mouvement ».
(function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Barre de progression + bouton retour en haut
  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);

  const toTop = document.createElement("button");
  toTop.type = "button";
  toTop.className = "to-top";
  toTop.setAttribute("aria-label", "Remonter en haut de la page");
  toTop.textContent = "↑";
  document.body.appendChild(toTop);
  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  });

  let ticking = false;
  const onScroll = () => {
    if (ticking) {
      return;
    }
    ticking = true;
    window.requestAnimationFrame(() => {
      ticking = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      bar.style.transform = `scaleX(${ratio})`;
      toTop.classList.toggle("is-shown", window.scrollY > 700);
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  if (reduced) {
    return;
  }

  // Apparitions décalées dans les grilles
  document.querySelectorAll(".reveal").forEach((element) => {
    const siblings = Array.from(element.parentElement ? element.parentElement.children : []).filter((child) =>
      child.classList.contains("reveal")
    );
    const index = siblings.indexOf(element);
    if (index > 0) {
      element.style.transitionDelay = `${Math.min(index, 5) * 80}ms`;
    }
  });

  // Compte à rebours : rebond quand un chiffre change
  document.querySelectorAll(".countdown__value").forEach((value) => {
    new MutationObserver(() => {
      value.classList.remove("is-tick");
      void value.offsetWidth;
      value.classList.add("is-tick");
    }).observe(value, { childList: true, characterData: true, subtree: true });
  });

  // Inclinaison légère des billets au survol (souris uniquement)
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".pass-card__media, .pass-tile__media").forEach((media) => {
      const image = media.querySelector("img");
      if (!image) {
        return;
      }
      media.addEventListener("mousemove", (event) => {
        const rect = media.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        image.style.transform = `scale(1.05) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
      });
      media.addEventListener("mouseleave", () => {
        image.style.transform = "";
      });
    });
  }
})();
