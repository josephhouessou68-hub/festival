(function () {
  const path = window.location.pathname.replace(/\/+$/, "").replace(/\.html$/, "") || "/";
  const accountPages = ["/connexion", "/inscription", "/mon-compte", "/mot-de-passe-oublie"];

  const footer = document.querySelector(".site-footer");
  if (!footer) {
    return;
  }

  const festivalList = footer.querySelector(".footer-col ul");
  if (!festivalList) {
    return;
  }

  if (!festivalList.querySelector('a[href="index.html"]')) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = "index.html";
    link.textContent = "Accueil";
    item.appendChild(link);
    festivalList.insertBefore(item, festivalList.firstChild);
  }

  const accountItem = document.createElement("li");
  const accountLink = document.createElement("a");
  accountLink.href = "/connexion";
  accountLink.dataset.accountLink = "true";
  accountLink.textContent = "Connexion";
  if (accountPages.includes(path)) {
    accountLink.setAttribute("aria-current", "page");
  }
  accountItem.appendChild(accountLink);
  festivalList.appendChild(accountItem);

  footer.querySelectorAll("a[href]").forEach((link) => {
    if (link.dataset.accountLink === "true") {
      return;
    }
    const href = link.getAttribute("href");
    if (!href || href.includes("#") || !/\.html$|^\//.test(href)) {
      return;
    }
    const clean = href.replace(/^\.?\//, "/").replace(/\.html$/, "").replace(/\/+$/, "") || "/";
    if (clean === path) {
      link.setAttribute("aria-current", "page");
    }
  });

  const setAccount = (user) => {
    const loggedIn = Boolean(user);
    accountLink.href = loggedIn ? "/mon-compte" : "/connexion";
    accountLink.textContent = loggedIn ? "Mon compte" : "Connexion";
    document.querySelectorAll("[data-account-nav]").forEach((link) => {
      link.href = loggedIn ? "/mon-compte" : "/connexion";
      link.textContent = loggedIn ? "Mon compte" : "Connexion";
    });
  };

  fetch("/api/me", {
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => setAccount(data && data.user))
    .catch(() => setAccount(null));
})();
