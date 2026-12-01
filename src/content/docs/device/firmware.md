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
make verify                          # format, host tests, Clippy, both OLED builds
make flash                           # build, flash with partitions + rollback bootloader, monitor
make monitor                         # serial monitor only
```

Always flash with `make flash`. Plain `espflash flash` replaces the A/B
partition table and rollback bootloader, so updates can't roll back safely.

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

## Self-test

The same console can check the board's hardware for you. It's useful after
building a board, or when a reading looks wrong and you want to know which
part is to blame. Type `TEST:ALL`, or test one part:

| Line | What it checks |
| --- | --- |
| `TEST:I2C` | The SHT30 and the OLED each answer at one address |
| `TEST:SHT30` | Three reads with good checksums and room-like values |
| `TEST:PMS` | The particle sensor wakes, sends good frames, sleeps and wakes again |
| `TEST:OLED` | Every pixel on, two checkerboards, then a border with `TOP LEFT` |
| `TEST:LED` | Red, green, blue, then white |
| `TEST:BUTTONS` | Nothing pressed for 2 s, then each button when you're asked |

Each result prints as a `SELFTEST` line with `PASS`, `FAIL` or `SKIP`, and a
summary comes at the end. The board can't see its own screen or LED, so watch
those yourself. A button you don't press in 10 s is a `SKIP`, not a failure.
`TEST:ALL` takes about a minute, and the monitor goes back to normal afterwards.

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
release and offers the sh1106 image to monitors over the air.

Stuck on a build or flash? Email me at
[hello.zeesh@gmail.com](mailto:hello.zeesh@gmail.com) and I'll help.
