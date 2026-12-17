// Mémorise le choix de langue (cookie lu par les redirections par pays).
document.addEventListener("click", (event) => {
  const link = event.target.closest && event.target.closest("a.lang-switch");
  if (link) {
    document.cookie = `mfb_lang=${link.dataset.lang === "fr" ? "fr" : "en"}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }
});
