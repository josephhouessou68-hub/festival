document.documentElement.classList.add("js");

// Lien de revendeur : ?r=REV-XXXXX, mémorisé 30 jours et envoyé au paiement.
try {
  const r = new URLSearchParams(location.search).get("r");
  if (r && /^REV-[A-Za-z0-9]{5}$/.test(r)) localStorage.setItem("mfb_reseller", `${r.toUpperCase()}|${Date.now()}`);
} catch { /* stockage indisponible */ }
const resellerCode = () => {
  try {
    const [code, at] = String(localStorage.getItem("mfb_reseller") || "").split("|");
    return code && Date.now() - Number(at) < 30 * 864e5 ? code : "";
  } catch { return ""; }
};

const loader = document.querySelector(".loader");

if (loader) {
  const bar = loader.querySelector("[data-loader-bar]");
  const pct = loader.querySelector("[data-loader-pct]");
  let progress = 0;
  let finished = false;

  const renderLoader = (value) => {
    progress = value;
    if (bar) {
      bar.style.width = `${value}%`;
    }
    if (pct) {
      pct.textContent = String(Math.round(value));
    }
  };

  const finishLoader = () => {
    if (finished) {
      return;
    }
    finished = true;
    window.clearInterval(loaderTimer);
    renderLoader(100);
    window.setTimeout(() => {
      loader.classList.add("is-done");
    }, 150);
  };

  renderLoader(8);
  const loaderTimer = window.setInterval(() => {
    if (progress < 92) {
      renderLoader(Math.min(progress + Math.random() * 30, 92));
    }
  }, 80);
  window.addEventListener("load", finishLoader, { once: true });
  window.setTimeout(finishLoader, 900);
}

document.querySelectorAll("[data-hero-video]").forEach((video) => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  // Safari/iOS : lecture automatique seulement si la vidéo est muette (propriété, pas seulement l'attribut).
  video.muted = true;
  video.defaultMuted = true;
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = "auto";

  const playVideo = () => {
    if (!video.paused) {
      return;
    }
    const playback = video.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(() => {});
    }
  };

  playVideo();
  ["loadedmetadata", "loadeddata", "canplay"].forEach((name) => video.addEventListener(name, playVideo));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      playVideo();
    }
  });
  // Mode économie d'énergie iOS : la lecture démarre au premier geste.
  ["touchend", "click", "keydown"].forEach((name) => document.addEventListener(name, playVideo, { once: true, passive: true }));
});

const header = document.querySelector(".site-header");

if (header) {
  const updateHeader = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  };
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });
}

const navToggle = document.querySelector(".nav-toggle");
const primaryNav = document.getElementById("primary-nav");

if (navToggle && primaryNav) {
  const setNavOpen = (isOpen) => {
    primaryNav.classList.toggle("is-open", isOpen);
    navToggle.setAttribute("aria-expanded", String(isOpen));
    navToggle.setAttribute("aria-label", isOpen ? "Fermer le menu" : "Ouvrir le menu");
    document.body.classList.toggle("nav-open", isOpen);
  };

  navToggle.addEventListener("click", () => {
    setNavOpen(navToggle.getAttribute("aria-expanded") !== "true");
  });

  primaryNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setNavOpen(false));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setNavOpen(false);
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) {
      setNavOpen(false);
    }
  });
}

const pad = (value) => String(value).padStart(2, "0");

document.querySelectorAll("[data-countdown]").forEach((countdown) => {
  const targetValue = countdown.dataset.countdown || "2027-08-21T16:00:00+01:00";
  const target = new Date(targetValue).getTime();

  if (Number.isNaN(target)) {
    return;
  }

  const units = {
    days: countdown.querySelector('[data-unit="days"]'),
    hours: countdown.querySelector('[data-unit="hours"]'),
    minutes: countdown.querySelector('[data-unit="minutes"]'),
    seconds: countdown.querySelector('[data-unit="seconds"]'),
  };

  if (!units.days || !units.hours || !units.minutes || !units.seconds) {
    return;
  }

  let timer;

  const updateCountdown = () => {
    const distance = target - Date.now();

    if (distance <= 0) {
      units.days.textContent = "00";
      units.hours.textContent = "00";
      units.minutes.textContent = "00";
      units.seconds.textContent = "00";
      if (timer) {
        window.clearInterval(timer);
      }
      return;
    }

    const days = Math.floor(distance / 86400000);
    const hours = Math.floor((distance % 86400000) / 3600000);
    const minutes = Math.floor((distance % 3600000) / 60000);
    const seconds = Math.floor((distance % 60000) / 1000);

    units.days.textContent = pad(days);
    units.hours.textContent = pad(hours);
    units.minutes.textContent = pad(minutes);
    units.seconds.textContent = pad(seconds);
  };

  updateCountdown();
  timer = window.setInterval(updateCountdown, 1000);
});

document.querySelectorAll("[data-newsletter]").forEach((form) => {
  const message = form.querySelector("[data-form-message]");

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (message) {
      message.textContent = (document.documentElement.lang === "en" ? "Thanks! You are subscribed to the newsletter." : "Merci ! Ton inscription à la newsletter est confirmée.");
      message.classList.remove("is-error");
      message.classList.add("is-success");
    }

    form.reset();
  });
});

document.querySelectorAll("[data-contact-form]").forEach((form) => {
  const message = form.querySelector("[data-form-message]");

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (message) {
      message.textContent = (document.documentElement.lang === "en" ? "Message sent! The team will reply within 48 business hours." : "Message envoyé ! L'équipe te répond sous 48 h ouvrées.");
      message.classList.remove("is-error");
      message.classList.add("is-success");
    }

    form.reset();
  });
});

const filterButtons = document.querySelectorAll("[data-filter]");
const artistCards = document.querySelectorAll("[data-artist]");
const artistCount = document.querySelector("[data-artist-count]");

if (filterButtons.length && artistCards.length) {
  const updateFilter = (filter) => {
    let visible = 0;

    artistCards.forEach((card) => {
      const matches = filter === "all" || card.dataset.day === filter;
      card.classList.toggle("is-hidden", !matches);
      if (matches) {
        visible += 1;
      }
    });

    if (artistCount) {
      artistCount.textContent = (document.documentElement.lang === "en" ? `${visible} artist${visible > 1 ? "s" : ""} shown` : `${visible} artiste${visible > 1 ? "s" : ""} affiché${visible > 1 ? "s" : ""}`);
    }
  };

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      filterButtons.forEach((item) => {
        const isActive = item === button;
        item.classList.toggle("is-active", isActive);
        item.setAttribute("aria-pressed", String(isActive));
      });
      updateFilter(button.dataset.filter);
    });
  });
}

const bookingDialog = document.getElementById("booking-dialog");

if (bookingDialog) {
  const bookingForm = bookingDialog.querySelector("#booking-form");
  const bookingPass = bookingDialog.querySelector("#booking-pass");
  const bookingPassName = bookingDialog.querySelector("[data-pass-name]");
  const bookingSummary = bookingDialog.querySelector("[data-booking-summary]");
  const bookingMessage = bookingDialog.querySelector("[data-form-message]");
  const bookingClose = bookingDialog.querySelector("[data-close-dialog]");
  const bookingTriggers = document.querySelectorAll("[data-pass]");

  const openBooking = (pass, price) => {
    if (bookingPass) {
      bookingPass.value = `${pass} — ${price}`;
    }
    if (bookingPassName) {
      bookingPassName.textContent = pass;
    }
    if (bookingSummary) {
      bookingSummary.innerHTML = `<span>${pass}</span><strong>${price}</strong>`;
    }
    if (bookingMessage) {
      bookingMessage.textContent = "";
      bookingMessage.classList.remove("is-error");
      bookingMessage.classList.remove("is-success");
    }

    if (typeof bookingDialog.showModal === "function") {
      bookingDialog.showModal();
    } else {
      bookingDialog.setAttribute("open", "");
    }

    document.body.classList.add("dialog-open");

    const firstField = bookingDialog.querySelector('input[name="prenom"]');
    if (firstField) {
      window.setTimeout(() => firstField.focus(), 80);
    }
  };

  bookingTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      openBooking(trigger.dataset.pass, trigger.dataset.price);
    });
  });

  if (bookingClose) {
    bookingClose.addEventListener("click", () => bookingDialog.close());
  }

  bookingDialog.addEventListener("close", () => {
    document.body.classList.remove("dialog-open");
  });

  bookingDialog.addEventListener("click", (event) => {
    if (event.target === bookingDialog) {
      bookingDialog.close();
    }
  });

  const payButton = bookingDialog.querySelector("#booking-pay");

  if (bookingForm && payButton) {
    payButton.addEventListener("click", async () => {
      if (!bookingForm.checkValidity()) {
        bookingForm.reportValidity();
        return;
      }

      const data = Object.fromEntries(new FormData(bookingForm).entries());
      const passParts = String(data.pass || "").split(" — ");
      if (passParts.length > 1) {
        passParts.pop();
      }
      const passType = passParts.join(" — ");

      const showMessage = (text, isError) => {
        if (!bookingMessage) {
          return;
        }
        bookingMessage.textContent = text;
        bookingMessage.classList.toggle("is-error", Boolean(isError));
        bookingMessage.classList.toggle("is-success", !isError);
      };

      const EN = document.documentElement.lang === "en";
      payButton.disabled = true;
      showMessage(EN ? "Redirecting to secure payment…" : "Redirection vers le paiement sécurisé…", false);

      try {
        const response = await fetch("/api/pay/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            pass: passType,
            prenom: data.prenom,
            nom: data.nom,
            email: data.email,
            quantite: Number(data.quantite) || 1,
            lang: EN ? "en" : "fr",
            cc: document.documentElement.dataset.cc || "",
            reseller: resellerCode(),
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (response.ok && payload.checkoutUrl) {
          window.location.assign(payload.checkoutUrl);
          return;
        }
        showMessage(payload.error || (EN ? "Payment is temporarily unavailable. Please try again in a moment." : "Le paiement est momentanément indisponible. Réessaie dans un instant."), true);
      } catch (error) {
        showMessage(EN ? "Connection failed. Check your network and try again." : "Connexion impossible. Vérifie ton réseau et réessaie.", true);
      }
      payButton.disabled = false;
    });
  }
}

document.querySelectorAll("[data-carousel]").forEach((carousel) => {
  const track = carousel.querySelector("[data-carousel-track]");
  const prev = carousel.querySelector("[data-carousel-prev]");
  const next = carousel.querySelector("[data-carousel-next]");
  const count = carousel.querySelector("[data-carousel-count]");
  const progress = carousel.querySelector(".carousel__progress i");

  if (!track) {
    return;
  }

  const items = Array.from(track.children).filter((item) => item.nodeType === 1);
  const total = items.length;

  if (!total) {
    return;
  }

  const format = (value) => String(value).padStart(2, "0");
  const maxScroll = () => Math.max(0, track.scrollWidth - track.clientWidth);
  const itemLeft = (index) => items[index].offsetLeft - track.offsetLeft;
  let frame = 0;

  const currentIndex = () => {
    let closest = 0;
    let distance = Infinity;

    items.forEach((item, index) => {
      const delta = Math.abs(itemLeft(index) - track.scrollLeft);
      if (delta < distance) {
        distance = delta;
        closest = index;
      }
    });

    return closest;
  };

  const update = () => {
    const max = maxScroll();
    const ratio = max > 0 ? track.scrollLeft / max : 0;
    const index = Math.round(ratio * Math.max(total - 1, 0));

    if (count) {
      count.textContent = `${format(index + 1)} / ${format(total)}`;
    }
    if (progress) {
      progress.style.width = `${((index + 1) / total) * 100}%`;
    }
    if (prev) {
      prev.disabled = track.scrollLeft <= 2;
    }
    if (next) {
      next.disabled = track.scrollLeft >= max - 2;
    }
  };

  const go = (direction) => {
    const targetIndex = Math.max(0, Math.min(total - 1, currentIndex() + direction));
    const target = Math.min(itemLeft(targetIndex), maxScroll());
    track.scrollTo({ left: target, behavior: "smooth" });
  };

  if (prev) {
    prev.addEventListener("click", () => go(-1));
  }
  if (next) {
    next.addEventListener("click", () => go(1));
  }

  track.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  });

  track.addEventListener(
    "scroll",
    () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(update);
    },
    { passive: true }
  );

  window.addEventListener("resize", update);
  update();
});

const revealElements = document.querySelectorAll(".reveal");

if (revealElements.length) {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    revealElements.forEach((element) => observer.observe(element));
  } else {
    revealElements.forEach((element) => element.classList.add("is-visible"));
  }
}

document.querySelectorAll("[data-year]").forEach((element) => {
  element.textContent = new Date().getFullYear();
});
