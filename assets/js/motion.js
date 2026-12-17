// Petites interactions : retour en haut, décalage des apparitions,
// rebond du compte à rebours, inclinaison légère des billets. Rien si « moins de mouvement ».
(function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Bouton retour en haut
  const toTop = document.createElement("button");
  toTop.type = "button";
  toTop.className = "to-top";
  toTop.setAttribute("aria-label", "Remonter en haut de la page");
  toTop.textContent = "↑";
  document.body.appendChild(toTop);
  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  });

  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  document.body.appendChild(bar);

  let ticking = false;
  const onScroll = () => {
    if (ticking) {
      return;
    }
    ticking = true;
    window.requestAnimationFrame(() => {
      ticking = false;
      toTop.classList.toggle("is-shown", window.scrollY > 700);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  // Chargement instantané : on précharge la page au survol / à l'appui sur un lien
  const prefetched = new Set();
  const prefetch = (event) => {
    const link = event.target.closest && event.target.closest("a[href]");
    if (!link || link.target === "_blank" || link.origin !== window.location.origin) {
      return;
    }
    const url = link.href.split("#")[0];
    if (!url || prefetched.has(url) || url === window.location.href.split("#")[0] || link.pathname.startsWith("/api/")) {
      return;
    }
    prefetched.add(url);
    const hint = document.createElement("link");
    hint.rel = "prefetch";
    hint.href = url;
    document.head.appendChild(hint);
  };
  document.addEventListener("pointerenter", prefetch, { capture: true, passive: true });
  document.addEventListener("touchstart", prefetch, { capture: true, passive: true });
  document.addEventListener("focusin", prefetch, { passive: true });

  if (reduced) {
    return;
  }

  // Prix : compte jusqu'à la valeur quand la carte apparaît
  const priceNodes = document.documentElement.lang === "en" ? [] : document.querySelectorAll(".pass-card__price, .pass-tile__price");
  if ("IntersectionObserver" in window && priceNodes.length) {
    const countObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            return;
          }
          countObserver.unobserve(entry.target);
          const node = Array.from(entry.target.childNodes).find((child) => child.nodeType === 3 && /\d/.test(child.textContent));
          if (!node) {
            return;
          }
          const original = node.textContent;
          const target = Number(original.replace(/\D/g, ""));
          if (!target) {
            return;
          }
          const start = performance.now();
          const duration = 900;
          const step = (now) => {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            node.textContent = Math.round(target * eased).toLocaleString("fr-FR").replace(/\u202f/g, " ") + (original.endsWith(" ") ? " " : "");
            if (t < 1) {
              window.requestAnimationFrame(step);
            } else {
              node.textContent = original;
            }
          };
          window.requestAnimationFrame(step);
        });
      },
      { threshold: 0.6 }
    );
    priceNodes.forEach((node) => countObserver.observe(node));
  }

  // Boutons principaux « magnétiques » (souris uniquement)
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".btn--primary").forEach((button) => {
      button.addEventListener("mousemove", (event) => {
        const rect = button.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) * 0.12;
        const y = (event.clientY - rect.top - rect.height / 2) * 0.2;
        button.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      });
      button.addEventListener("mouseleave", () => {
        button.style.translate = "";
      });
    });
  }

  // Héros : défilement en parallaxe léger (propriété `translate`, sans toucher aux autres transformations)
  const heroEl = document.querySelector(".hero");
  if (heroEl) {
    const layers = [
      [heroEl.querySelector(".jungle--left"), -0.08],
      [heroEl.querySelector(".jungle--right"), -0.12],
      [heroEl.querySelector(".hero__content"), 0.06],
    ].filter(([node]) => node);
    let parallaxTick = false;
    window.addEventListener(
      "scroll",
      () => {
        if (parallaxTick || window.scrollY > window.innerHeight * 1.2) {
          return;
        }
        parallaxTick = true;
        window.requestAnimationFrame(() => {
          parallaxTick = false;
          layers.forEach(([node, speed]) => {
            node.style.translate = `0 ${(window.scrollY * speed).toFixed(1)}px`;
          });
        });
      },
      { passive: true }
    );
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
