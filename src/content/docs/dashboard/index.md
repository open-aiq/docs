---
title: Dashboard guide
description: Check readings and manage your devices from the web.
---

Anyone can open `/`, `/map` and `/devices/:id`. Sign in to manage your devices under `/app`.

The home page shows one city's average air. Pick another city from the menu, or switch to **Map** to see the monitors behind it.

On the map, nearby monitors join into a bubble. The big number is their average AQI, and the small one is how many there are. Click a bubble for the details, or a single monitor for its latest reading. [Privacy and public map](./privacy/) explains what counts.

Pick a device to see its current reading and history. It shows as offline after 20 minutes without a reading, and as no-readings if it's never reported.

History has four timelines:

- `daily`: hourly points, in your local time zone
- `weekly` or `monthly`: daily points
- `yearly`: monthly points

Charts cover AQI, particulates, temperature, humidity and heat index when available. Missing data shows as a gap, not a zero.

In **Monitor settings** you can rename a monitor, mark it indoor or outdoor, make its readings public, share its location, copy its device ID, or delete it. To add a monitor or replace its key, use the [mobile app](./app/). It sends the key to the monitor over Bluetooth, so the secret never has to be copied by hand.

The [mobile app](./app/) has the same views, plus live readings, firmware updates and device logs.

## Admin pages

If you're an admin, your avatar menu has an **Admin** link. Pages show values as
plain text; pick **Edit** to change them. The sidebar shows the menu for where you
are, and the trail at the top takes you back.

- **Users.** Search by name or email, or show only active or suspended accounts,
  then open someone. The sidebar has their
  **Profile**, **Monitors** and **Account access**, where you can suspend, restore
  or delete the account.
- **Monitors.** Search every monitor by name or device ID, or show only public or
  private ones. Open one for its **Readings**, **History**, **Locations**, **Logs**
  and **Settings**. You can filter logs by the levels and
  tags the monitor has logged, such as `warn` or `wifi`. You can turn sharing off, but only the owner can turn it on.
- **Admins.** Invite someone by email, or remove them. You can show only admins or
  only open invitations. Someone new gets a sign-up
  email. Someone with an account gets access on their next visit, so let them know.

Admins can't be suspended or deleted until their admin access is removed, and the
last admin can't be removed.

## Your account

Open your avatar and pick **Manage account**. There you can:

- **Change your username.**
- **See how you sign in**: your email addresses, connected Google or GitHub accounts, and your password. You can add, remove or switch any of them, as long as at least one way to sign in remains.
- **Delete your account.** This removes every monitor you own, with its readings, logs and update history, then your sign-in. It can't be undone, so the dashboard asks you to type `farewell` first. If you only want a break, signing out keeps everything.

The [mobile app](./app/) has the same page under **Settings**, then **Manage account**.
