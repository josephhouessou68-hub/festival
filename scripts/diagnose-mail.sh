#!/usr/bin/env bash
# Diagnostic de l'envoi d'e-mails (Resend + inscription) de madforbounce.xyz.
#   bash scripts/diagnose-mail.sh [adresse-de-test]
# Prérequis : curl, node, vercel (connecté, projet lié : lance-le depuis ~/festival).
# Le jeton admin est lu dans ~/.mfb_token (ou la variable SCAN_TOKEN). Rien de secret n'est affiché.

SITE="${SITE:-https://madforbounce.xyz}"
TO="${1:-sponsoring@madforbounce.xyz}"
DOMAIN="madforbounce.xyz"
PROBLEMS=0
FIXED=0

ok()   { printf '  \033[32mOK\033[0m   %s\n' "$*"; }
ko()   { printf '  \033[31mPROBLÈME\033[0m %s\n' "$*"; PROBLEMS=$((PROBLEMS+1)); }
info() { printf '  ..   %s\n' "$*"; }
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }
ask()  { local a; read -r -p "  → $1 [o/N] " a; [[ "$a" =~ ^[oOyY]$ ]]; }

jget() { node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const o=JSON.parse(d);const v=process.argv[1].split(".").reduce((a,k)=>a==null?a:a[k],o);console.log(v===undefined?"":typeof v==="object"?JSON.stringify(v):v)}catch{console.log("")}})' "$1"; }
doh()  { curl -s -m 10 -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$1&type=$2" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{(JSON.parse(d).Answer||[]).forEach(a=>console.log(a.data))}catch{}})'; }

for cmd in curl node; do command -v "$cmd" >/dev/null || { echo "Il manque : $cmd"; exit 1; }; done

# --- Jeton admin -------------------------------------------------------------
TOKEN="${SCAN_TOKEN:-}"
[ -z "$TOKEN" ] && [ -f "$HOME/.mfb_token" ] && TOKEN="$(cat "$HOME/.mfb_token")"
if [ -z "$TOKEN" ]; then
  read -r -s -p "Jeton admin (SCAN_TOKEN, non affiché) : " TOKEN; echo
fi

# --- 1. Site joignable ------------------------------------------------------
step "1. Le site répond-il ?"
code=$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$SITE/api/pricing?lang=fr")
if [ "$code" = "200" ]; then ok "API en ligne ($SITE)"; else ko "L'API répond $code. Le site n'est pas (re)déployé ou le réseau bloque. Lance : vercel --prod"; fi

# --- 2. Variables Vercel ----------------------------------------------------
step "2. Variables d'environnement Vercel (Production)"
NEED_DEPLOY=0
if command -v vercel >/dev/null; then
  ENVLIST="$(vercel env ls production 2>/dev/null)"
  if [ -z "$ENVLIST" ]; then
    info "Impossible de lire la liste (vercel non connecté ou projet non lié). Lance « vercel link » puis recommence."
  else
    has() { printf '%s\n' "$ENVLIST" | grep -qw "$1"; }
    for v in RESEND_API_KEY MAIL_FROM SESSION_SECRET SCAN_TOKEN DATABASE_URL; do
      if has "$v"; then ok "$v présente"; else
        ko "$v ABSENTE"
        case "$v" in
          SESSION_SECRET)
            ask "Générer et ajouter SESSION_SECRET ?" && {
              node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | vercel env add SESSION_SECRET production >/dev/null 2>&1 && { ok "SESSION_SECRET ajoutée"; NEED_DEPLOY=1; FIXED=$((FIXED+1)); } || ko "Échec de l'ajout"; } ;;
          MAIL_FROM)
            ask "Ajouter MAIL_FROM = Mad For Bounce <noreply@$DOMAIN> ?" && {
              printf '%s' "Mad For Bounce <noreply@$DOMAIN>" | vercel env add MAIL_FROM production >/dev/null 2>&1 && { ok "MAIL_FROM ajoutée"; NEED_DEPLOY=1; FIXED=$((FIXED+1)); } || ko "Échec de l'ajout"; } ;;
          RESEND_API_KEY)
            ask "Saisir la clé Resend maintenant (non affichée) ?" && {
              read -r -s -p "  Clé Resend (re_…) : " K; echo
              printf '%s' "$K" | vercel env add RESEND_API_KEY production >/dev/null 2>&1 && { ok "RESEND_API_KEY ajoutée"; NEED_DEPLOY=1; FIXED=$((FIXED+1)); } || ko "Échec de l'ajout"; unset K; } ;;
        esac
      fi
    done
  fi
else
  info "CLI vercel introuvable : étape ignorée."
fi

if [ "$NEED_DEPLOY" = "1" ]; then
  ask "Redéployer maintenant (obligatoire pour appliquer les changements) ?" && { vercel --prod >/dev/null 2>&1 && ok "Redéployé" || ko "Échec du déploiement (lance « vercel --prod » à la main)"; sleep 5; }
fi

# --- 3. Resend : test direct -------------------------------------------------
step "3. Resend accepte-t-il l'envoi ? (vers $TO)"
R=$(curl -s -m 20 -X POST "$SITE/api/admin/mail-test" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "{\"to\":\"$TO\"}")
if [ -z "$R" ]; then ko "Pas de réponse du serveur."
elif [ "$(printf '%s' "$R" | jget error)" != "" ]; then
  ko "$(printf '%s' "$R" | jget error) → le jeton ~/.mfb_token n'est pas celui de Vercel (ou PR #27 pas déployée). Régénère-le puis « vercel --prod »."
else
  FROM=$(printf '%s' "$R" | jget from); STATUS=$(printf '%s' "$R" | jget status); DETAIL=$(printf '%s' "$R" | jget detail); PROB=$(printf '%s' "$R" | jget probleme)
  info "Expéditeur utilisé : ${FROM:-?}"
  if [ -n "$PROB" ]; then ko "$PROB"
  elif [ "$STATUS" = "200" ]; then ok "Resend a accepté l'e-mail (vérifie la boîte $TO et les spams)"
  else
    ko "Resend a répondu $STATUS : $DETAIL"
    case "$STATUS:$DETAIL" in
      *"only send testing"*|*"your own email"*) info "→ MAIL_FROM est encore l'adresse de test : mets noreply@$DOMAIN (étape 2)." ;;
      403:*"not verified"*|403:*"domain"*)       info "→ Domaine non vérifié : Resend → Domains → « Verify DNS Records » (voir étape 4)." ;;
      401:*|403:*"API key"*)                      info "→ Clé Resend invalide/supprimée : crée-en une nouvelle (Resend → API Keys) et remets-la dans Vercel." ;;
      422:*)                                      info "→ Adresse d'expéditeur invalide : format attendu  Mad For Bounce <noreply@$DOMAIN>." ;;
      429:*)                                      info "→ Limite d'envoi atteinte : attends un peu." ;;
    esac
  fi
fi

# --- 4. DNS du domaine -------------------------------------------------------
step "4. DNS de $DOMAIN (SPF, DKIM, DMARC)"
if [ -z "$(doh cloudflare.com A)" ]; then
  info "Requêtes DNS impossibles depuis ici (réseau) : étape ignorée. Vérifie les enregistrements dans Resend → Domains (tous doivent être « Verified »)."
else
DKIM=$(doh "resend._domainkey.$DOMAIN" TXT)
[ -n "$DKIM" ] && printf '%s' "$DKIM" | grep -q 'p=' && ok "DKIM présent (resend._domainkey)" || ko "DKIM absent : copie le TXT « resend._domainkey » depuis Resend → Domains."
SPF=$(doh "send.$DOMAIN" TXT)
printf '%s' "$SPF" | grep -qi 'amazonses' && ok "SPF présent (send.$DOMAIN)" || ko "SPF absent sur send.$DOMAIN : ajoute le TXT « v=spf1 include:amazonses.com ~all » indiqué par Resend."
MX=$(doh "send.$DOMAIN" MX)
[ -n "$MX" ] && ok "MX de retour présent (send.$DOMAIN)" || ko "MX absent sur send.$DOMAIN : ajoute l'enregistrement MX donné par Resend."
DMARC=$(doh "_dmarc.$DOMAIN" TXT)
[ -n "$DMARC" ] && ok "DMARC présent" || info "DMARC absent (facultatif mais conseillé) : TXT _dmarc = « v=DMARC1; p=none; rua=mailto:contact@$DOMAIN »."
info "Corrige un DNS chez Spaceship, puis clique sur « Verify DNS Records » dans Resend."
fi

# --- 5. Parcours d'inscription (code OTP) -----------------------------------
step "5. Inscription : le code de validation part-il ? ($TO)"
REG=$(curl -s -m 20 -X POST "$SITE/api/auth/register" -H 'Content-Type: application/json' \
  -d "{\"prenom\":\"Test\",\"nom\":\"Diagnostic\",\"email\":\"$TO\",\"telephone\":\"+22961000000\",\"password\":\"Test12345\",\"passwordConfirm\":\"Test12345\"}")
if [ "$(printf '%s' "$REG" | jget emailSent)" = "true" ]; then ok "Compte créé et code envoyé"
elif [ "$(printf '%s' "$REG" | jget emailSent)" = "false" ]; then ko "Compte créé mais l'envoi du code a échoué (voir causes ci-dessous)."
else
  info "Compte déjà existant ou refusé : test du renvoi de code."
  RS=$(curl -s -m 20 -X POST "$SITE/api/auth/resend-code" -H 'Content-Type: application/json' -d "{\"email\":\"$TO\",\"purpose\":\"verify\"}")
  MSG=$(printf '%s' "$RS" | jget message); ERR=$(printf '%s' "$RS" | jget error)
  if [ -n "$MSG" ]; then ok "Renvoi accepté (si le compte est déjà validé, aucun mail n'est envoyé : c'est normal)"
  elif [ "$ERR" = "Erreur interne du serveur." ]; then ko "Erreur interne sur le code OTP : SESSION_SECRET manquante (étape 2) ou base de données injoignable (DATABASE_URL)."
  else ko "Réponse : ${ERR:-$RS}"; fi
fi

# --- Bilan -------------------------------------------------------------------
step "Bilan"
if [ "$PROBLEMS" -eq 0 ]; then
  echo "  Aucun problème détecté. Si rien n'arrive : regarde les spams et Resend → Emails (statut « Delivered »)."
else
  echo "  $PROBLEMS point(s) à corriger ($FIXED corrigé(s) automatiquement). Corrige puis relance : bash scripts/diagnose-mail.sh"
  echo "  Besoin d'aide ? Copie le résultat (aucun secret n'y figure) et envoie-le moi."
fi
