(function () {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const params = new URLSearchParams(window.location.search);

  const api = async (path, options = {}) => {
    const response = await fetch(path, {
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      ...options,
    });
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }
    if (!response.ok) {
      const error = new Error(data.error || "Une erreur est survenue. Réessaie dans un instant.");
      error.fields = data.fields || {};
      error.code = data.code || "";
      error.status = response.status;
      error.emailSent = data.emailSent;
      throw error;
    }
    return data;
  };

  const setMessage = (element, text, state) => {
    if (!element) {
      return;
    }
    element.textContent = text;
    element.classList.remove("is-success", "is-error");
    if (state) {
      element.classList.add(state);
    }
  };

  const clearErrors = (form) => {
    form.querySelectorAll(".field.is-invalid").forEach((field) => field.classList.remove("is-invalid"));
    form.querySelectorAll("[data-error-for]").forEach((element) => {
      element.textContent = "";
    });
    form.querySelectorAll('[aria-invalid="true"]').forEach((element) => {
      element.removeAttribute("aria-invalid");
    });
  };

  const applyErrors = (form, fields) => {
    let first = null;
    Object.entries(fields || {}).forEach(([name, message]) => {
      const input = form.elements.namedItem(name);
      if (input) {
        const field = input.closest(".field");
        if (field) {
          field.classList.add("is-invalid");
        }
        input.setAttribute("aria-invalid", "true");
        if (!first) {
          first = input;
        }
      }
      const error = form.querySelector(`[data-error-for="${name}"]`);
      if (error) {
        error.textContent = message;
      }
    });
    if (first) {
      first.focus();
    }
  };

  const setLoading = (button, loading, label) => {
    if (!button) {
      return;
    }
    if (loading) {
      button.dataset.idleLabel = button.textContent;
      button.textContent = label;
      button.setAttribute("aria-busy", "true");
      button.disabled = true;
    } else {
      button.textContent = button.dataset.idleLabel || button.textContent;
      button.removeAttribute("aria-busy");
      button.disabled = false;
    }
  };

  const safeNext = (value) => {
    if (!value || !value.startsWith("/") || value.startsWith("//")) {
      return "/mon-compte";
    }
    return value;
  };

  const loginForm = document.querySelector("[data-login-form]");
  // Garde la destination (ex. retour vers la boutique) si le visiteur choisit de creer son compte.
  const nextForLinks = params.get("next");
  if (nextForLinks) {
    document.querySelectorAll('a[href="/inscription"]').forEach((link) => {
      link.href = `/inscription?next=${encodeURIComponent(nextForLinks)}`;
    });
  }

  if (loginForm) {
    const message = loginForm.querySelector("[data-form-message]");
    const submit = loginForm.querySelector('button[type="submit"]');
    const emailInput = loginForm.elements.namedItem("email");

    if (params.get("inscription") === "1") {
      setMessage(message, "Ton compte est créé. Connecte-toi pour accéder à ton espace festivalier.", "is-success");
      if (emailInput && params.get("email")) {
        emailInput.value = params.get("email");
      }
    } else if (params.get("deconnexion") === "1") {
      setMessage(message, "Tu es bien déconnecté. À bientôt dans le bounce.", "is-success");
    } else if (params.get("reset") === "1") {
      setMessage(message, "Ton mot de passe a été mis à jour. Tu peux te connecter.", "is-success");
    }

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearErrors(loginForm);
      setMessage(message, "", null);

      const email = String(emailInput ? emailInput.value : "").trim().toLowerCase();
      const password = String(loginForm.elements.namedItem("password").value || "");
      const fields = {};

      if (!emailPattern.test(email)) {
        fields.email = "Saisis une adresse e-mail valide.";
      }
      if (!password) {
        fields.password = "Saisis ton mot de passe.";
      }
      if (Object.keys(fields).length) {
        applyErrors(loginForm, fields);
        return;
      }

      setLoading(submit, true, "Connexion…");
      try {
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        window.location.assign(safeNext(params.get("next")));
      } catch (error) {
        if (error.code === "EMAIL_NOT_VERIFIED") {
          const delivery = error.emailSent === false ? "&emailSent=0" : "";
          window.location.assign(`/inscription?verifier=1&email=${encodeURIComponent(email)}${delivery}`);
          return;
        }
        setMessage(message, error.message, "is-error");
        if (Object.keys(error.fields || {}).length) {
          applyErrors(loginForm, error.fields);
        }
        setLoading(submit, false);
      }
    });
  }

  const registerForm = document.querySelector("[data-register-form]");
  const verifyForm = document.querySelector("[data-verify-form]");
  let verifyEmail = "";

  const showVerify = (email, sent) => {
    if (!verifyForm) {
      return;
    }
    verifyEmail = email;
    if (registerForm) {
      registerForm.hidden = true;
    }
    verifyForm.hidden = false;
    const intro = verifyForm.querySelector("[data-verify-intro]");
    if (intro) {
      intro.textContent = sent
        ? `Nous venons d'envoyer un code à 6 chiffres à ${email}. Il est valable 10 minutes. Pense à vérifier tes spams.`
        : `L'e-mail n'a pas pu partir. Appuie sur « Renvoyer le code » pour réessayer (${email}).`;
    }
    const codeInput = verifyForm.elements.namedItem("code");
    if (codeInput) {
      codeInput.focus();
    }
  };

  if (verifyForm) {
    const message = verifyForm.querySelector("[data-form-message]");
    const submit = verifyForm.querySelector('button[type="submit"]');
    const resend = verifyForm.querySelector("[data-resend-code]");

    if (params.get("verifier") === "1" && emailPattern.test(params.get("email") || "")) {
      showVerify(String(params.get("email")).toLowerCase(), params.get("emailSent") !== "0");
    }

    verifyForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearErrors(verifyForm);
      setMessage(message, "", null);
      const code = String(verifyForm.elements.namedItem("code").value || "").trim();
      if (!/^[0-9]{6}$/.test(code)) {
        applyErrors(verifyForm, { code: "Saisis le code à 6 chiffres." });
        return;
      }
      setLoading(submit, true, "Vérification…");
      try {
        await api("/api/auth/verify-email", {
          method: "POST",
          body: JSON.stringify({ email: verifyEmail, code }),
        });
        const nextParam = params.get("next") && safeNext(params.get("next")) !== "/mon-compte" ? `&next=${encodeURIComponent(params.get("next"))}` : "";
        window.location.assign(`/connexion?inscription=1&email=${encodeURIComponent(verifyEmail)}${nextParam}`);
      } catch (error) {
        setMessage(message, error.message, "is-error");
        if (Object.keys(error.fields || {}).length) {
          applyErrors(verifyForm, error.fields);
        }
        setLoading(submit, false);
      }
    });

    if (resend) {
      resend.addEventListener("click", async () => {
        setMessage(message, "", null);
        resend.disabled = true;
        try {
          const data = await api("/api/auth/resend-code", {
            method: "POST",
            body: JSON.stringify({ email: verifyEmail }),
          });
          setMessage(message, data.message, "is-success");
        } catch (error) {
          setMessage(message, error.message, "is-error");
        }
        window.setTimeout(() => {
          resend.disabled = false;
        }, 30000);
      });
    }
  }

  if (registerForm) {
    const message = registerForm.querySelector("[data-form-message]");
    const submit = registerForm.querySelector('button[type="submit"]');

    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearErrors(registerForm);
      setMessage(message, "", null);

      const get = (name) => String(registerForm.elements.namedItem(name).value || "");
      const values = {
        prenom: get("prenom").trim(),
        nom: get("nom").trim(),
        email: get("email").trim().toLowerCase(),
        telephone: get("telephone").trim(),
        password: get("password"),
        passwordConfirm: get("passwordConfirm"),
      };
      const fields = {};

      if (values.prenom.length < 2) {
        fields.prenom = "Indique ton prénom (2 caractères minimum).";
      }
      if (values.nom.length < 2) {
        fields.nom = "Indique ton nom (2 caractères minimum).";
      }
      if (!emailPattern.test(values.email)) {
        fields.email = "Saisis une adresse e-mail valide.";
      }
      if (!/^\+?[0-9\s().-]{8,20}$/.test(values.telephone)) {
        fields.telephone = "Saisis un numéro de téléphone valide.";
      }
      if (values.password.length < 8) {
        fields.password = "Le mot de passe doit contenir au moins 8 caractères.";
      } else if (!/[A-Za-z]/.test(values.password) || !/[0-9]/.test(values.password)) {
        fields.password = "Ajoute au moins une lettre et un chiffre.";
      }
      if (values.password !== values.passwordConfirm) {
        fields.passwordConfirm = "Les mots de passe ne correspondent pas.";
      }
      if (Object.keys(fields).length) {
        applyErrors(registerForm, fields);
        return;
      }

      setLoading(submit, true, "Création du compte…");
      try {
        const created = await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(values),
        });
        showVerify(values.email, created.emailSent !== false);
      } catch (error) {
        setMessage(message, error.message, "is-error");
        if (Object.keys(error.fields || {}).length) {
          applyErrors(registerForm, error.fields);
        }
        setLoading(submit, false);
      }
    });
  }

  const forgotForm = document.querySelector("[data-forgot-form]");
  const resetForm = document.querySelector("[data-reset-form]");
  let resetEmail = "";

  if (forgotForm && resetForm) {
    forgotForm.hidden = false;
    resetForm.hidden = true;
  }

  if (forgotForm) {
    const message = forgotForm.querySelector("[data-form-message]");
    const submit = forgotForm.querySelector('button[type="submit"]');

    forgotForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearErrors(forgotForm);
      setMessage(message, "", null);

      const email = String(forgotForm.elements.namedItem("email").value || "").trim().toLowerCase();
      if (!emailPattern.test(email)) {
        applyErrors(forgotForm, { email: "Saisis une adresse e-mail valide." });
        return;
      }

      setLoading(submit, true, "Envoi en cours…");
      try {
        const data = await api("/api/auth/forgot", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        setMessage(message, data.message, "is-success");
        if (resetForm) {
          resetEmail = email;
          forgotForm.hidden = true;
          resetForm.hidden = false;
          const resetMessage = resetForm.querySelector("[data-form-message]");
          setMessage(resetMessage, data.message, "is-success");
          const codeInput = resetForm.elements.namedItem("code");
          if (codeInput) {
            codeInput.focus();
          }
        }
      } catch (error) {
        setMessage(message, error.message, "is-error");
        if (Object.keys(error.fields || {}).length) {
          applyErrors(forgotForm, error.fields);
        }
      } finally {
        setLoading(submit, false);
      }
    });
  }

  if (resetForm) {
    const message = resetForm.querySelector("[data-form-message]");
    const submit = resetForm.querySelector('button[type="submit"]');

    resetForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearErrors(resetForm);
      setMessage(message, "", null);

      const password = String(resetForm.elements.namedItem("password").value || "");
      const passwordConfirm = String(resetForm.elements.namedItem("passwordConfirm").value || "");
      const fields = {};

      const code = String(resetForm.elements.namedItem("code").value || "").trim();
      if (!/^[0-9]{6}$/.test(code)) {
        fields.code = "Saisis le code à 6 chiffres reçu par e-mail.";
      }
      if (password.length < 8) {
        fields.password = "Le mot de passe doit contenir au moins 8 caractères.";
      } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        fields.password = "Ajoute au moins une lettre et un chiffre.";
      }
      if (password !== passwordConfirm) {
        fields.passwordConfirm = "Les mots de passe ne correspondent pas.";
      }
      if (Object.keys(fields).length) {
        applyErrors(resetForm, fields);
        return;
      }

      setLoading(submit, true, "Mise à jour…");
      try {
        const data = await api("/api/auth/reset", {
          method: "POST",
          body: JSON.stringify({ email: resetEmail, code, password, passwordConfirm }),
        });
        setMessage(message, data.message, "is-success");
        resetForm.reset();
        window.setTimeout(() => {
          window.location.assign("/connexion?reset=1");
        }, 1800);
      } catch (error) {
        setMessage(message, error.message, "is-error");
        if (Object.keys(error.fields || {}).length) {
          applyErrors(resetForm, error.fields);
        }
        setLoading(submit, false);
      }
    });
  }

  const accountPage = document.querySelector("[data-account-page]");

  if (accountPage) {
    const ticketsRoot = accountPage.querySelector("[data-tickets]");
    const ticketsLoading = accountPage.querySelector("[data-tickets-loading]");
    const ticketsCount = accountPage.querySelector("[data-tickets-count]");
    const accountError = accountPage.querySelector("[data-account-error]");
    const logoutButton = accountPage.querySelector("[data-logout]");

    const setText = (name, value) => {
      accountPage.querySelectorAll(`[data-user-${name}]`).forEach((element) => {
        element.textContent = value;
      });
    };

    const formatDate = (value) => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        return "Date inconnue";
      }
      return new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(date);
    };

    let ticketViewer = null;
    const openTicketViewer = (src, alt) => {
      if (!ticketViewer) {
        ticketViewer = document.createElement("dialog");
        ticketViewer.className = "ticket-viewer";
        ticketViewer.setAttribute("aria-label", "Billet en entier");
        const close = document.createElement("button");
        close.type = "button";
        close.className = "ticket-viewer__close";
        close.setAttribute("aria-label", "Fermer");
        close.textContent = "×";
        const stage = document.createElement("div");
        stage.className = "ticket-viewer__stage";
        const big = document.createElement("img");
        big.className = "ticket-viewer__img";
        stage.appendChild(big);
        ticketViewer.append(close, stage);
        close.addEventListener("click", () => ticketViewer.close());
        ticketViewer.addEventListener("click", (event) => {
          if (event.target === ticketViewer || event.target === stage) {
            ticketViewer.close();
          }
        });
        document.body.appendChild(ticketViewer);
      }
      const big = ticketViewer.querySelector(".ticket-viewer__img");
      big.src = src;
      big.alt = alt;
      if (typeof ticketViewer.showModal === "function") {
        ticketViewer.showModal();
      } else {
        ticketViewer.setAttribute("open", "");
      }
    };

    const renderTickets = (tickets, chain, wallet) => {
      if (!ticketsRoot) {
        return;
      }
      ticketsRoot.textContent = "";
      if (ticketsCount) {
        ticketsCount.textContent = `${tickets.length} billet${tickets.length > 1 ? "s" : ""}`;
      }

      if (!tickets.length) {
        const empty = document.createElement("div");
        empty.className = "account-empty";
        const title = document.createElement("h4");
        title.textContent = "Aucun billet pour le moment.";
        const text = document.createElement("p");
        text.textContent =
          "Tes billets apparaîtront ici dès ton achat. Le QR code s'active quand le paiement est validé.";
        const link = document.createElement("a");
        link.className = "btn btn--primary";
        link.href = "/fr/tickets";
        link.textContent = "Voir la billetterie";
        empty.append(title, text, link);
        ticketsRoot.appendChild(empty);
        return;
      }

      const list = document.createElement("div");
      list.className = "ticket-list";

      tickets.forEach((ticket) => {
        // Billets payés et achats en attente, avec le même design que la billetterie et l'e-mail.
        {
          const art = document.createElement("figure");
          art.className = "ticket-art";
          const badge = document.createElement("p");
          badge.className = `ticket-art__status${ticket.status === "paye" ? " is-paid" : ""}`;
          badge.textContent = ticket.statusLabel || "";
          const picture = document.createElement("img");
          picture.src = `/api/tickets/${encodeURIComponent(ticket.id)}/image?v=4`;
          picture.alt = `Billet ${ticket.type || ""} ${ticket.reference}`.trim();
          picture.width = 1500;
          picture.height = 500;
          picture.loading = "lazy";
          const caption = document.createElement("figcaption");
          const details = document.createElement("dl");
          details.className = "ticket-art__details";
          const addDetail = (label, value) => {
            const wrap = document.createElement("div");
            const term = document.createElement("dt");
            term.textContent = label;
            const desc = document.createElement("dd");
            desc.textContent = value;
            wrap.append(term, desc);
            details.appendChild(wrap);
          };
          addDetail("Pass", ticket.type || "Pass festival");
          addDetail("Prix", ticket.price || "—");
          addDetail("Quantité", `${ticket.quantite || 1} pass`);
          caption.append(details);
          if (ticket.status === "paye" && chain && chain.enabled) {
            const nft = document.createElement("p");
            nft.className = "ticket-art__nft";
            if (ticket.nftTokenId) {
              if (chain.explorer && chain.contract) {
                const link = document.createElement("a");
                link.href = `${chain.explorer}/address/${chain.contract}`;
                link.target = "_blank";
                link.rel = "noopener";
                link.textContent = `NFT ${ticket.reference} · voir sur la blockchain`;
                nft.append(link);
              } else {
                nft.textContent = `NFT ${ticket.reference}`;
              }
            } else {
              nft.textContent = "NFT en cours de création…";
            }
            caption.append(nft);
          }
          if (ticket.status === "paye") {
            const download = document.createElement("a");
            download.href = picture.src;
            download.download = `billet-${ticket.reference}.png`;
            download.textContent = "Télécharger mon billet";
            caption.append(download);
          }
          picture.tabIndex = 0;
          picture.setAttribute("role", "button");
          picture.title = "Toucher pour voir le billet en entier";
          picture.addEventListener("click", () => openTicketViewer(picture.src, picture.alt));
          picture.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openTicketViewer(picture.src, picture.alt);
            }
          });
          const frame = document.createElement("div");
          frame.className = "ticket-art__frame";
          frame.append(picture);
          art.append(badge, frame, caption);
          list.appendChild(art);
        }
      });

      ticketsRoot.appendChild(list);

      if (wallet && chain && chain.enabled) {
        const walletNote = document.createElement("p");
        walletNote.className = "account-panel__hint";
        walletNote.textContent = `Ton wallet de billets (${chain.network}) : ${wallet}`;
        ticketsRoot.appendChild(walletNote);
      }
    };

    if (logoutButton) {
      logoutButton.addEventListener("click", async () => {
        setLoading(logoutButton, true, "Déconnexion…");
        try {
          await api("/api/auth/logout", { method: "POST", body: "{}" });
        } catch (error) {
          setMessage(accountError, error.message, "is-error");
        }
        window.location.assign("/connexion?deconnexion=1");
      });
    }

    Promise.all([api("/api/me"), api("/api/tickets")])
      .then(([me, tickets]) => {
        const user = me.user;
        if (!user) {
          window.location.replace("/connexion?next=%2Fmon-compte");
          return;
        }
        setText("prenom", user.prenom);
        setText("nom", user.nom);
        setText("email", user.email);
        setText("telephone", user.telephone);
        setText("nom-complet", `${user.prenom} ${user.nom}`);
        setText(
          "initiales",
          `${(user.prenom || "?").charAt(0)}${(user.nom || "?").charAt(0)}`.toUpperCase()
        );
        if (ticketsLoading) {
          ticketsLoading.hidden = true;
        }
        renderTickets(tickets.tickets || [], tickets.chain, tickets.wallet);
      })
      .catch((error) => {
        if (error.status === 401) {
          window.location.replace("/connexion?next=%2Fmon-compte");
          return;
        }
        if (ticketsLoading) {
          ticketsLoading.hidden = true;
        }
        setMessage(accountError, error.message, "is-error");
      });
  }
})();
