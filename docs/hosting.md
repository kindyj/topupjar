# Hosting

**Nothing is in place.** No web app, no domain, no DNS, no mail domain, no Stripe account settings and no Google client exist for Top Up Jar as of 2026-12-29. This file says what is planned, and each line moves to "In place" with its date when it is done and checked.

## Planned

- **Domain:** `topupjar.com`, at Cloudflare, proxied to the web app, with the origin locked to Cloudflare.
- **Web app:** Azure App Service on Linux, Node 22, named `topupjar`, in a resource group of its own, on the plan the owner's other apps share.
- **Database:** SQLite on the host's `/home/data` disk, one instance, no WAL.
- **Backup:** a daily copy to Azure Blob Storage through the web app's managed identity. It is switched on and a restore is tried before the first real purchase.
- **Mail:** sign-in links from `mail.topupjar.com` through Resend.
- **Payments:** Stripe, in test mode until the owner decides otherwise.
- **Sign in with Google:** a web client of its own in Google Cloud.

## In place

Nothing yet.

## Who may change it

The owner, or an agent he has asked in that conversation. No deploy runs unattended.
