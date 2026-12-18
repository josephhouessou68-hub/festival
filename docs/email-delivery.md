# Configuration et vérification des e-mails

Le site envoie les e-mails transactionnels par l'API Resend. Une clé API et une adresse expéditrice vérifiée sont indispensables ; sans elles, le serveur signale maintenant l'échec au lieu de prétendre qu'un e-mail a été envoyé.

## Variables à configurer

Dans les variables d'environnement de production de l'hébergeur, configure :

- `RESEND_API_KEY` : clé API Resend (ne jamais la publier ni la mettre dans Git).
- `MAIL_FROM` : expéditeur appartenant à un domaine vérifié dans Resend, par exemple `Mad For Bounce <billetterie@madforbounce.xyz>`.
- `ADMIN_EMAIL` : boîte de réception des alertes de propositions, demandes staff et revendeurs. Par défaut : `contact@madforbounce.xyz`.
- `PUBLIC_URL` : URL publique du site, par exemple `https://madforbounce.xyz`.

Vérifie dans Resend que le domaine expéditeur est validé et que les enregistrements DNS demandés (SPF/DKIM) sont publiés. Ajoute aussi le domaine d'envoi aux réglages de livraison/DMARC selon la configuration du domaine.

## Vérifier la réception

Après avoir configuré les variables, redéploie le site puis vérifie la boîte de réception et les courriers indésirables. Pour tester les principaux modèles d'e-mail depuis un environnement local disposant des mêmes variables :

```sh
node scripts/test-mail.js adresse-de-test@example.com
```

Le paiement d'un billet reste confirmé même si son e-mail échoue. Les confirmations concernées sont conservées et peuvent être retentées avec :

```sh
node scripts/resend-ticket-emails.js
```

Les propositions d'artistes en attente peuvent être retentées avec `node scripts/resend-proposals.js`. La réponse d'envoi indique que Resend a accepté le message ; cela ne garantit pas à elle seule son placement dans la boîte principale du destinataire.

Les e-mails en attente des formulaires newsletter/contact, des demandes staff/revendeur, des décisions et des codes d'accès peuvent être retentés avec :

```sh
node scripts/resend-pending-emails.js
```

Le formulaire de contact conserve les demandes même si l'un des e-mails échoue ; le formulaire indique alors clairement l'état d'envoi.
