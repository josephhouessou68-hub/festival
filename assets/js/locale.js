// URL /fr|en/<page>/<pays> : ajoute le code pays (d'après l'IP) et le propage aux liens internes.
(() => {
  const parts = location.pathname.split("/").filter(Boolean);
  if (!/^(fr|en)$/.test(parts[0] || "")) return;
  const lang = parts[0];
  const isCc = (x) => /^[A-Za-z]{2}$/.test(x || "");
  const pages = /^(lineup|tickets|info|legal)$/;
  const page = pages.test(parts[1] || "") ? parts[1] : "";
  let cc = isCc(page ? parts[2] : parts[1]) ? (page ? parts[2] : parts[1]).toLowerCase() : "";

  const apply = () => {
    document.documentElement.dataset.cc = cc;
    const target = `/${lang}${page ? "/" + page : ""}/${cc}`;
    if (cc && location.pathname !== target) {
      try { history.replaceState(null, "", target + location.search + location.hash); } catch { /* ignoré */ }
    }
    document.querySelectorAll('a[href^="/fr"],a[href^="/en"]').forEach((a) => {
      const m = a.getAttribute("href").match(/^\/(fr|en)(?:\/(lineup|tickets|info|legal))?(#.*)?$/);
      if (m && cc) a.setAttribute("href", `/${m[1]}${m[2] ? "/" + m[2] : ""}/${cc}${m[3] || ""}`);
    });
  };
  if (cc) { apply(); return; }
  fetch(`/api/pricing?lang=${lang}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d && /^[A-Za-z]{2}$/.test(d.country || "")) { cc = d.country.toLowerCase(); apply(); } })
    .catch(() => {});
})();
