---
title: Firmware setup
description: Flash a release or build from source.
---

The firmware lives in [`open-aiq/device`](https://github.com/open-aiq/device):
Rust on ESP-IDF for the ESP32-S3.

## Flash a release

Each [firmware release](../../releases/) has two images per OLED controller:

| File | Use |
| --- | --- |
| `airmonitor-<version>-<oled>-full.bin` | First USB flash, written at `0x0`:<br />Bootloader<br />Partition table<br />App |
| `airmonitor-<version>-<oled>-ota.bin` | App image only, used for over-the-air updates |

```bash
espflash write-bin 0x0 airmonitor-<version>-sh1106-full.bin
```

Check it against `SHA256SUMS` first. You only flash over USB once; after that,
updates arrive [over the air](../ota/).

## Build from source

You need the Xtensa Rust toolchain from
[espup](https://github.com/esp-rs/espup) and
[espflash](https://github.com/esp-rs/espflash). `rust-toolchain.toml` selects
the `esp` toolchain.

```bash
make help                            # every command
make build                           # release build for the default SH1106 OLED
make build OLED_CONTROLLER=ssd1306
make verify                          # format, README, host tests, Clippy for both OLEDs
make flash                           # build, flash with partitions + rollback bootloader, monitor
make monitor                         # serial monitor only
```

Flash with `make flash`. It writes the A/B partition table and the rollback
bootloader, so a bad update can roll back. `cargo run` refuses and points you
there. Plain `espflash flash` and `cargo espflash flash` read `espflash.toml`,
which names the same table and the bootloader that `make build` copies to
`target/bootloader.bin`.

The backend URL defaults to `https://api.air-iq.net/api/v1`. To use your own,
set `BACKEND_BASE_URL` at build time. HTTPS uses ESP-IDF's built-in certificate
bundle.

## Serial console

With `make monitor` open, type a line and press Enter instead of pressing
buttons:

| Line | Same as |
| --- | --- |
| `BTN:PAIR` | Holding the pair button for 3 s |
| `BTN:LEFT` / `BTN:RIGHT` | Left / right button |
| `BTN:HELP` | Lists these commands |

Both the UART0 console and the native USB-Serial-JTAG port are read. The
`serial-buttons` cargo feature (on by default) provides this; build with
`--no-default-features` to remove it, which also removes the self-test.

## Self-test

The same console can check the board's hardware for you. It's useful after
building a board, or when a reading looks wrong and you want to know which
part is to blame. Type `TEST:ALL`, or test one part:

| Line | What it checks | Takes |
| --- | --- | --- |
| `TEST:ALL` | Everything below, in this order | About 1 min |
| `TEST:I2C` | The SHT30 and the OLED each answer at one address | Instant |
| `TEST:SHT30` | Three reads with good checksums and room-like values | 2 s |
| `TEST:PMS` | Wake, 5 s of good frames, sleep (5 s quiet), wake again | Up to 30 s |
| `TEST:OLED` | Every pixel on, two checkerboards, then a border with `TOP LEFT` | 6 s |
| `TEST:LED` | Red, green, blue, then white | 6 s |
| `TEST:BUTTONS` | 2 s with nothing pressed, then right, left and pair in turn | Up to 30 s |

Each result prints as a `SELFTEST` line with `PASS`, `FAIL` or `SKIP`, and a
summary comes at the end. The board can't see its own screen or LED, so those
checks pass once everything is drawn; watch the board yourself. A button you
don't press in 10 s is a `SKIP`, not a failure. The monitor goes back to normal
afterwards.

<details>
<summary>More about the self-test</summary>

- A button that reads pressed for under 30 ms counts as a glitch and fails
  `button glitches`. That usually means a noisy pin or a bouncy switch.
- The main loop pauses while a test runs, and the particle sensor goes back to
  its duty cycle afterwards.
- Test frames never reach the uploaded average.

</details>

## Hardware acceptance

<details>
<summary>The full check I run on a new board, for each OLED build</summary>

1. Run `TEST:ALL`, pressing each button when asked, and check there's no
   `FAIL`.
2. Confirm the expected OLED and SHT30 addresses in the boot log.
3. Confirm temperature and humidity samples every 20 seconds, and that the
   PMS5003 logs `awake, warming up` every 5 minutes, then `asleep after N
   frames` 60 seconds later (N is about 13) with the fan audibly stopping.
4. Confirm `Open AIQ` shows from power-on, and that buttons (or `BTN:LEFT` /
   `BTN:RIGHT`) cycle the AQI, readings, and network screens without bounce.
   Check the WiFi icon is struck through with the router off, and that the
   resting heartbeat matches the AQI band's colour.
5. Confirm BLE is not advertising until `BTN:PAIR` or a 3 s pair-button hold.
   Confirm writes before passkey pairing are rejected, and that the passkey
   shown on the OLED or serial log pairs.
6. Exercise `PING`, fragmented commands, `INFO`, `SCAN`, `LIVE:ON`, `LOAD`,
   `SAVE`, and `CLEAR` (bonds removed) over BLE.
7. Verify bad WiFi credentials leave BLE available, then provision valid ones.
8. Verify an authenticated upload returns HTTP 201 and survives a reboot.
9. Disconnect each sensor in turn and verify other services keep running.
   With the PMS5003 unplugged, the AQI screen shows `no PM reading` after the
   first burst.
10. Publish a newer release, approve it in the app and verify `succeeded`.
    Verify that a wrong `sha256` is rejected without switching slots, that a
    panicking image rolls back and reports `failed`, and that an image that
    can't upload rolls itself back after 5 minutes.

</details>

## Development provisioning

A development build can seed empty storage, skipping the app:

```bash
MOCK_WIFI_SSID=... MOCK_WIFI_PASSWORD=... \
MOCK_DEVICE_ID=dev_... MOCK_DEVICE_KEY=sk_... \
MOCK_LAT=24.8607 MOCK_LON=67.0011 make build
```

These values are compiled into the binary, so never share or release it.
`WIPE_CONFIG_ON_BOOT=1` erases storage on every boot; use it only when you mean
to reset.

## Releases

Maintainers run `make release version=<x.y.z> info="<label>"` on `main`. It
checks the [version registry](../../releases/), runs `make ci`, builds both
images for both OLED controllers, and pushes a `release/vX.Y.Z` branch with its
tag and a draft release. Merging that branch's PR into `deploy` publishes the
release and registers the sh1106 OTA image with the backend, so monitors are
offered it. ssd1306 images are still registered by hand (one image per
version). The shared steps are on [Releases and versions](../../releases/#making-a-release).

Stuck on a build or flash? Email me at
[hello.zeesh@gmail.com](mailto:hello.zeesh@gmail.com) and I'll help.
