---
title: Firmware updates and logs
description: Owner-approved updates with rollback, and device logs.
---

## Over-the-air updates

Nothing installs until the owner approves it:

1. A release is published to the backend with version, HTTPS download URL,
   SHA-256, and size.
2. The app shows **Update available** for monitors reporting an older version.
3. The owner approves it, creating an update job.
4. After its next upload, or on `OTA:CHECK`, the monitor fetches the job from
   `GET /device/ota`.
5. It streams the image over HTTPS into the inactive slot, checking size and
   SHA-256. Sampling and Bluetooth pause while the screen shows the progress in
   10 % steps over `Updating, keep power`.
6. It switches slots, reports `installing`, and reboots.
7. After its first successful upload (Wi-Fi plus both sensors), the new
   firmware marks itself good and reports `succeeded`.

While downloading, the monitor reports `downloading` to
`POST /device/ota/status` at 0 % and then about every 25 %: the check runs at
each 10 % screen step, so reports land at about 0, 30, 50, 80 and 100 %.

If something fails, the monitor stays safe:

- A failed download or checksum leaves the current firmware running and reports
  `failed`.
- If the new firmware can't upload within 5 minutes, the firmware itself marks
  it bad and reboots into the previous slot. If it crashes or resets before
  then, the bootloader rolls back on the next boot. Either way, the old
  firmware reports `failed: rolled back to <version>`.

You can cancel an approved job until the monitor starts downloading it. If a
cancel lands just as the monitor picks the job up, its next progress report
gets a `409`. The monitor then stops, keeps its current firmware, and answers a
waiting phone with `OTA:NONE`.

Job states: `approved`, `downloading`, `installing`, then `succeeded`,
`failed`, or `cancelled`.

## Device logs

The monitor keeps its last 64 important events and uploads them in batches of
up to 50. Owners read them in the app under **Logs**. Events include:

- boot, with the reset reason and a boot counter
- Wi-Fi connects and failures
- failed uploads
- Bluetooth pairing and provisioning
- every update step
- all warnings and errors

```json
{"entries":[{"level":"warn","tag":"wifi","message":"reconnect failed: ...","uptime_ms":183000,"boot_count":12,"ts":1793700000}],"dropped":0}
```

`ts` is Unix time, omitted until the clock syncs. `boot_count` is kept apart
from the settings, so `CLEAR` doesn't reset it. `dropped` counts entries lost
to a full buffer. Limit: 20 log uploads per monitor per hour. Logs never
contain secrets.

<details>
<summary>When logs are sent</summary>

- once Wi-Fi is up after boot, and again after a new setup (`SAVE`)
- after each good upload
- after the `installing` report, before the update reboot
- when a download is cancelled
- after a `failed` report
- before the reboot when a new image times out and rolls itself back

The old firmware doesn't send them with its "rolled back" report. Entries leave
the monitor only after the backend answers with a 2xx.

</details>
