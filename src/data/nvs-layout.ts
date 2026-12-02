// Where the monitor keeps its settings in flash (NVS).
//
// Hand-kept for now, copied exactly from open-aiq/device
// `src/storage/keys.rs`. A later change replaces this file with an extractor
// that reads that file at the latest shipped firmware tag.

export type NvsEntry = { namespace: string; keys: string[]; holds: string }

export const nvsLayout: NvsEntry[] = [
  { namespace: 'config', keys: ['cfg'], holds: 'The whole config as one JSON record. `CLEAR` erases the whole `config` namespace.' },
  {
    namespace: 'config',
    keys: ['ssid', 'pass', 'lat', 'lon', 'devid', 'devkey'],
    holds: 'The same, one key per setting, as firmware 0.4.5 and earlier kept it. Still written on every save, so a rollback finds them.',
  },
  { namespace: 'sys', keys: ['boots'], holds: 'Boot counter (`u32`), sent with every log entry as `boot_count`. `CLEAR` doesn\'t touch it.' },
]
