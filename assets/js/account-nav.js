(function () {
  const path = window.location.pathname.replace(/\/+$/, "").replace(/\.html$/, "") || "/";
  const accountPages = ["/connexion", "/inscription", "/mon-compte", "/mot-de-passe-oublie"];

  const loggedInPath = "/mon-compte";
  const loginPath = "/connexion";

  function addAccountLink(list, className) {
    if (!list || list.querySelector("[data-account-link]")) return null;
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = loginPath;
    link.dataset.accountLink = "true";
    link.textContent = "Connexion";
    if (className) link.className = className;
    if (accountPages.includes(path)) link.setAttribute("aria-current", "page");
    item.appendChild(link);
    list.appendChild(item);
    return link;
  }

  const overlayList = document.querySelector(".nav-overlay__list");
  const desktopList = document.querySelector(".nav-list");
  const footerList = document.querySelector(".site-footer .footer-col ul");

  const links = [
    addAccountLink(overlayList),
    addAccountLink(desktopList),
    addAccountLink(footerList),
  ].filter(Boolean);

  if (!links.length) return;

  function setAccount(user) {
    const loggedIn = Boolean(user);
    links.forEach((link) => {
      link.href = loggedIn ? loggedInPath : loginPath;
      link.textContent = loggedIn ? "Mon compte" : "Connexion";
    });
  }

  fetch("/api/me", {
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => setAccount(data && data.user))
    .catch(() => setAccount(null));
})();
