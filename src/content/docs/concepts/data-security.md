---
title: Data, credentials, and security
description: Who can access what, how data is protected, and which secrets to guard.
---

## Who can call what

Each caller has its own credential and reaches only its part of the API:

| Caller | Credential | Scope |
| --- | --- | --- |
| Dashboard | Clerk session token<br />`Authorization: Bearer …` | The signed-in owner's devices. The token's origin (`azp`) must be in `CLERK_AUTHORIZED_PARTIES`. |
| Mobile app | Clerk session token | Same as the dashboard, plus registering devices and replacing their keys. Mobile tokens have no origin; they're accepted when `CLERK_ALLOW_NATIVE_CLIENTS=true`. |
| Admin | Clerk session token of a user in the `admins` table | Every account and its devices, under `/admin` |
| Monitor | `X-Device-ID`<br />`X-Device-Key` | Its own:<br />Readings<br />Logs<br />Update job |
| Release pipeline | `Authorization: Bearer <FIRMWARE_PUBLISH_TOKEN>` | Publishing firmware releases only |
| Anyone | none | Public device pages<br />The map<br />Only for devices an owner made public |

The device ID (`dev_…`) is public. The device key (`sk_…`) is secret and shown
only once, when it's created or replaced. Those two requests are accepted only
from the mobile app; a dashboard session gets `403 mobile-app-required`. The
app sends the key to the monitor over the encrypted Bluetooth link and never
displays it.

The app signs in with its own screens through Clerk's Native API (enable it
in the Clerk dashboard). Google uses the phone's own account picker where it
can. GitHub, and Google everywhere else, open in the phone's secure browser
sheet, so the app never sees your password. Signing out of the app leaves that
browser signed in to GitHub, so sign out there too on a shared phone. The
session is kept in the iOS Keychain or Android's Keystore-backed storage,
never in a plain file.

Admin access starts as an invitation to an email address. It's taken up by the
first account that visits with that address as its verified primary email, and
from then on it belongs to that account, not the address. The very first admin
comes from the backend's `ADMIN_SEED_EMAIL`, which only counts while there are no
admins.

## Transport

- **Device to backend.** HTTPS, verified against ESP-IDF's built-in CA bundle.
- **Phone to device.** Bluetooth LE Secure Connections with passkey entry, so
  every command needs an encrypted, authenticated link. Bluetooth stays off
  until the owner holds the pair button, and each pairing window gets a new random
  6-digit passkey shown only on the monitor. See
  [BLE provisioning](../../device/ble/).
- **Firmware updates.** Images download over HTTPS and must match the published
  SHA-256 and size. Only owner-approved updates install, and a failing image
  rolls back. See [Firmware updates](../../device/ota/).

## Your IP address

Like any web server, the API sees the IP address behind every request, from a
browser, the app or a monitor. I use it for two things:

- **Rate limits.** Requests to the public pages and the map are counted per IP
  address, so one visitor can't flood the server. The count lives only in
  memory, for about a minute, and is never saved.
- **Request logs.** Each request is logged with its IP address, the time, the
  path and the result. That's how I spot abuse and track down problems. The
  logs stay with my hosting provider, Render, which deletes them after a set
  period.

## Keeping secrets out of Git

Never commit `.env` files, Clerk secret keys, device keys, firmware built with
`MOCK_*` values, database dumps, signing keystores, release tokens, or the Firebase service account key
(`FIREBASE_SERVICE_ACCOUNT`). Clerk
*publishable* keys are designed to be public. The backend redacts authorization
and device-key headers in its logs, and the firmware never logs secrets, since
device logs are uploaded.
