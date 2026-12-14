let sharedAudioContext: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) return null;

  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new AudioCtx();
    sharedNoiseBuffer = null;
  }

  return sharedAudioContext;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }

  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.04));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    // Exponentially tapered white noise for crisp mechanical transients
    const decay = 1 - i / length;
    channel[i] = (Math.random() * 2 - 1) * decay;
  }

  sharedNoiseBuffer = buffer;
  return buffer;
}

function scheduleClickImpulse(
  ctx: AudioContext,
  noiseBuffer: AudioBuffer,
  startTime: number,
  options: {
    noiseFreq: number;
    noiseGain: number;
    toneStartFreq: number;
    toneEndFreq: number;
    toneGain: number;
    duration: number;
  }
) {
  const { noiseFreq, noiseGain, toneStartFreq, toneEndFreq, toneGain, duration } =
    options;

  // 1. Mechanical contact noise burst
  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = noiseBuffer;

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(noiseFreq, startTime);
  bandpass.Q.setValueAtTime(2.4, startTime);

  const noiseAmp = ctx.createGain();
  noiseAmp.gain.setValueAtTime(0.0001, startTime);
  noiseAmp.gain.linearRampToValueAtTime(noiseGain, startTime + 0.0015);
  noiseAmp.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  noiseSource.connect(bandpass);
  bandpass.connect(noiseAmp);
  noiseAmp.connect(ctx.destination);

  noiseSource.start(startTime);
  noiseSource.stop(startTime + duration + 0.005);

  // 2. Short resonant switch housing "tick"
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(toneStartFreq, startTime);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(80, toneEndFreq),
    startTime + duration
  );

  const oscAmp = ctx.createGain();
  oscAmp.gain.setValueAtTime(0.0001, startTime);
  oscAmp.gain.linearRampToValueAtTime(toneGain, startTime + 0.0012);
  oscAmp.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(oscAmp);
  oscAmp.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.005);
}

/**
 * Synthesizes a crisp, tactile mechanical pull-chain "click-clack" sound using
 * the browser Web Audio API. Works 100% offline in static exports and Capacitor.
 */
export function playLampSwitchSound(turningOn: boolean, muted = false): void {
  if (muted) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const trigger = () => {
      const now = ctx.currentTime + 0.002;
      const noiseBuffer = getNoiseBuffer(ctx);

      // Initial pawl release "click"
      scheduleClickImpulse(ctx, noiseBuffer, now, {
        noiseFreq: turningOn ? 3400 : 2900,
        noiseGain: 0.28,
        toneStartFreq: turningOn ? 2350 : 1950,
        toneEndFreq: turningOn ? 880 : 680,
        toneGain: 0.14,
        duration: 0.016,
      });

      // Secondary contact snap "clack" ~28ms later
      scheduleClickImpulse(ctx, noiseBuffer, now + 0.028, {
        noiseFreq: turningOn ? 2400 : 1750,
        noiseGain: turningOn ? 0.36 : 0.28,
        toneStartFreq: turningOn ? 1550 : 1120,
        toneEndFreq: turningOn ? 420 : 290,
        toneGain: turningOn ? 0.22 : 0.17,
        duration: 0.024,
      });
    };

    if (ctx.state === "suspended") {
      void ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  } catch {
    // Safely no-op if Web Audio is blocked or unavailable
  }
}
