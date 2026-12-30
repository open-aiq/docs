---
title: Mobile app
description: Set up and watch your monitors from your phone.
---

The iOS and Android app uses your dashboard account. It isn't in the stores
yet, so build it from [`open-aiq/app`](https://github.com/open-aiq/app) and run
it on your phone with `make dev:prod`.

## What it does

- **Add a monitor.** Pair with the passkey on its screen, register it if it's
  new, choose Wi-Fi and enter its address. See
  [Register a device](../register-device/).
- **Online and live views.** Last-hour average and history from the backend,
  plus a live reading over Bluetooth when you're nearby. Temperature and
  humidity update every 20 seconds; PM and AQI every 5 minutes, after each
  60-second sensor burst. A new monitor's first online reading usually lands
  within 1–2 minutes, and at most about 5.
- **Monitor settings.** Everything the dashboard has, including the device
  ID, plus Wi-Fi, device details and factory reset. You can change the
  monitor's address from anywhere, with no Bluetooth. The app is also the only place to replace
  a monitor's key: while connected, it makes a new key and sends it
  to the monitor in one step.
- **Your account.** Tap your avatar to pick light or dark mode, open
  **Settings** (where **Manage account** covers your username, sign-in methods
  and deleting your account), open the **Docs** or the **Public map**, or
  **Sign out**.
- **Firmware updates.** Approve an **Update available** badge and watch it
  download and install. See [Firmware updates](../../device/ota/).
- **Logs.** Warnings, errors and key events from the monitor.

## Bluetooth access

On iOS 18 and later, a system sheet (AccessorySetupKit) lists monitors in
pairing mode, and the app can reach only the one you pick. On older iOS and on
Android, the app scans and asks for Bluetooth permission. Android also needs
location permission to scan.
