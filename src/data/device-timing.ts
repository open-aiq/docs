// The monitor's sampling and upload timing.
//
// Hand-kept for now, copied exactly from the constants block at the top of
// open-aiq/device `src/sensors/schedule.rs`. A later change replaces this file
// with an extractor that reads that block at the latest shipped firmware tag.

export type Timing = { name: string; value: string; meaning: string }

export const timings: Timing[] = [
  { name: 'CLIMATE_INTERVAL_MS', value: '20 s', meaning: 'How often the SHT30 is read and the screen and BLE live view get a fresh sample. The SHT30 is also read once right after boot.' },
  { name: 'UPLOAD_INTERVAL_MS', value: '10 min', meaning: 'How often the averaged reading is uploaded.' },
  { name: 'PMS_CYCLE_MS', value: '5 min', meaning: 'One wake, warm-up, sample and sleep cycle: two per 10-minute upload.' },
  { name: 'PMS_WARM_UP_MS', value: '30 s', meaning: 'Time after waking before frames count. The datasheet asks for at least 30 s for the fan to settle.' },
  { name: 'PMS_SAMPLE_MS', value: '30 s', meaning: 'How long frames are averaged once settled: about 13 frames at the sensor\'s steady 2.3 s output rate, more when the air changes fast.' },
  { name: 'PMS_REWAKE_AFTER_MS', value: '5 s', meaning: 'How long to wait for the first frame after a wake before sending the wake again.' },
  { name: 'PMS_REWAKES', value: '3', meaning: 'How many times one burst re-sends the wake before giving up until the next.' },
  { name: 'PMS_ERRORS_FOR_FAULT', value: '5', meaning: 'Failed reads in a row that count as a fault, even mid-burst.' },
]
