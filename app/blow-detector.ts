// Air hitting the microphone produces irregular, bass-heavy pressure changes.
// Repetition in either band suggests a voice or a musical note instead.
function periodic(signal: Float32Array, threshold: number) {
  // Compare pitch periods of 2.5–18 ms on the roughly 2 kHz signal.
  for (let lag = 5; lag <= 36; lag++) {
    let cross = 0;
    let energy = 0;
    for (let i = lag; i < signal.length; i++) {
      const a = signal[i];
      const b = signal[i - lag];
      cross += a * b;
      energy += a * a + b * b;
    }
    if (2 * cross > threshold * energy) return true;
  }
  return false;
}

export function createBlowDetector(sampleRate: number, sampleCount: number) {
  const stride = Math.round(sampleRate / 2000);
  const bass = new Float32Array(Math.ceil(sampleCount / stride));
  const treble = new Float32Array(bass.length);
  const alpha = 1 - Math.exp(-2 * Math.PI * 240 / sampleRate);
  let ambient = 0;
  let started = -1;
  let duration = 0;
  let previous = -1;
  let lastBlow = -1;

  return (samples: Float32Array, now: number) => {
    let power = 0;
    let bassPower = 0;
    let low = 0;
    let index = 0;
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i];
      power += sample * sample;
      low += alpha * (sample - low);
      bassPower += low * low;
      if (i % stride === 0) {
        bass[index] = low;
        treble[index++] = sample - low;
      }
    }

    const rms = Math.sqrt(power / samples.length);
    if (started < 0) started = now;
    const calibrating = now - started < 0.18;
    const minimum = 0.002;
    const threshold = Math.max(minimum, ambient * 2);
    const elapsed = now - previous;
    previous = now;
    // Keep the noise floor stable through short dips in a breath, but only
    // move snow on samples that still match the airflow pattern.
    const continuing = now - lastBlow < 0.13;
    if (calibrating || rms < threshold || bassPower < power * 0.2 ||
        periodic(bass, 0.54) || periodic(treble, 0.46)) {
      // Let background music raise the floor, limiting the impact of loud transients.
      const noise = calibrating ? rms : Math.min(rms, Math.max(0.012, threshold));
      const rate = calibrating || rms < minimum ? 0.4 : 0.14;
      if (!continuing) ambient += (noise - ambient) * rate;
      duration = 0;
      return 0;
    }

    // Reject brief bumps, clicks and plosives even when they are very loud.
    duration = elapsed > 0.1 ? 0 : duration + Math.min(elapsed, 0.04);
    if (!continuing && duration < 0.14) return 0;
    lastBlow = now;
    // Give gentle puffs visible movement while retaining headroom for harder blows.
    const excess = rms - threshold;
    return Math.sqrt(Math.min(1, 1.15 * excess / (excess + 0.032)));
  };
}
