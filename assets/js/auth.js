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
      error.status = response.status;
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
        setMessage(message, error.message, "is-error");
        if (Object.keys(error.fields || {}).length) {
          applyErrors(loginForm, error.fields);
        }
        setLoading(submit, false);
      }
    });
  }

  const registerForm = document.querySelector("[data-register-form]");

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
        await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify(values),
        });
        window.location.assign(
          `/connexion?inscription=1&email=${encodeURIComponent(values.email)}`
        );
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
  const token = params.get("token");

  if (forgotForm && resetForm) {
    if (token) {
      forgotForm.hidden = true;
      resetForm.hidden = false;
    } else {
      forgotForm.hidden = false;
      resetForm.hidden = true;
    }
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
        if (data.resetUrl) {
          const link = document.createElement("a");
          link.href = data.resetUrl;
          link.textContent = "Ouvrir le lien de réinitialisation (mode local)";
          link.style.display = "inline-block";
          link.style.marginTop = "0.4rem";
          link.style.color = "var(--blue)";
          link.style.textDecoration = "underline";
          link.style.textUnderlineOffset = "3px";
          message.appendChild(document.createElement("br"));
          message.appendChild(link);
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

      if (!token) {
        fields.token = "Le lien de réinitialisation est invalide.";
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
          body: JSON.stringify({ token, password, passwordConfirm }),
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

    const renderTickets = (tickets) => {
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
          "Tes pré-réservations et tes billets apparaîtront ici dès qu'ils seront rattachés à ton adresse e-mail.";
        const link = document.createElement("a");
        link.className = "btn btn--primary";
        link.href = "billetterie.html";
        link.textContent = "Voir la billetterie";
        empty.append(title, text, link);
        ticketsRoot.appendChild(empty);
        return;
      }

      const list = document.createElement("div");
      list.className = "ticket-list";

      tickets.forEach((ticket) => {
        const card = document.createElement("article");
        card.className = "ticket-card";

        const body = document.createElement("div");
        body.className = "ticket-card__body";

        const brand = document.createElement("p");
        brand.className = "ticket-brand";
        brand.append(document.createTextNode("Mad for "));
        const brandAccent = document.createElement("em");
        brandAccent.textContent = "Bounce";
        brand.append(brandAccent);

        const kicker = document.createElement("p");
        kicker.className = "ticket-kicker";
        kicker.textContent = "E-billet · 21—23 août 2026 · Cotonou";

        const top = document.createElement("div");
        top.className = "ticket-card__top";

        const type = document.createElement("h4");
        type.className = "ticket-card__type";
        type.textContent = ticket.type || "Pass festival";

        const status = document.createElement("span");
        status.className = "ticket-status";
        status.textContent = ticket.statusLabel || "Pré-réservé";

        top.append(type, status);

        const meta = document.createElement("dl");
        meta.className = "ticket-meta";

        const addMeta = (label, value) => {
          const group = document.createElement("div");
          const dt = document.createElement("dt");
          dt.textContent = label;
          const dd = document.createElement("dd");
          dd.textContent = value;
          group.append(dt, dd);
          meta.appendChild(group);
        };

        addMeta("Date d'achat", formatDate(ticket.date));
        addMeta("Référence", ticket.reference);
        addMeta("Quantité", `${ticket.quantite || 1} pass`);
        addMeta("Prix", ticket.price || "—");

        body.append(brand, kicker, top, meta);

        const qr = document.createElement("div");
        qr.className = "ticket-qr";
        const image = document.createElement("img");
        image.src = `/api/tickets/${encodeURIComponent(ticket.id)}/qr`;
        image.alt = `QR code du billet ${ticket.reference}`;
        image.loading = "lazy";
        image.width = 120;
        image.height = 120;
        const qrLabel = document.createElement("span");
        qrLabel.textContent = "E-billet";
        const serial = document.createElement("p");
        serial.className = "ticket-serial";
        serial.textContent = ticket.reference;
        qr.append(image, qrLabel, serial);

        card.append(body, qr);
        list.appendChild(card);
      });

      ticketsRoot.appendChild(list);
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
        renderTickets(tickets.tickets || []);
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
