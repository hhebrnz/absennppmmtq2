export const playShutterSound = () => {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    
    // Noise burst (shutter snap)
    const bufferSize = ctx.sampleRate * 0.1; // 100ms
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = 2000;
    
    const noiseEnvelope = ctx.createGain();
    noiseEnvelope.gain.setValueAtTime(0.8, now);
    noiseEnvelope.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
    
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseEnvelope);
    noiseEnvelope.connect(ctx.destination);
    
    // Mechanical click 1
    const osc1 = ctx.createOscillator();
    osc1.type = 'square';
    osc1.frequency.setValueAtTime(120, now);
    osc1.frequency.exponentialRampToValueAtTime(40, now + 0.05);
    
    const oscEnvelope1 = ctx.createGain();
    oscEnvelope1.gain.setValueAtTime(0.4, now);
    oscEnvelope1.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
    
    osc1.connect(oscEnvelope1);
    oscEnvelope1.connect(ctx.destination);
    
    // Mechanical click 2 (high frequency resonance)
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(4000, now);
    osc2.frequency.exponentialRampToValueAtTime(1000, now + 0.03);
    
    const oscEnvelope2 = ctx.createGain();
    oscEnvelope2.gain.setValueAtTime(0.3, now);
    oscEnvelope2.gain.exponentialRampToValueAtTime(0.01, now + 0.03);
    
    osc2.connect(oscEnvelope2);
    oscEnvelope2.connect(ctx.destination);
    
    noise.start(now);
    osc1.start(now);
    osc2.start(now);
    
    noise.stop(now + 0.1);
    osc1.stop(now + 0.05);
    osc2.stop(now + 0.05);
    
  } catch (e) {
    console.warn("Audio synthesis failed:", e);
  }
};

export const playSuccessSound = () => {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    
    // DANA notification sound is usually a bright, crisp "Ding-Ding"
    // Notes: B5, E6 (or similar interval) with a bright bell-like timbre
    const playBell = (frequency: number, startTime: number) => {
      // Main tone
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      
      // Overtone for bell-like sound
      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.value = frequency * 2.05; // Slightly detuned octave
      
      const oscGain = ctx.createGain();
      const overtoneGain = ctx.createGain();
      
      // Envelope for main tone
      oscGain.gain.setValueAtTime(0, startTime);
      oscGain.gain.linearRampToValueAtTime(0.4, startTime + 0.02);
      oscGain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.5);
      
      // Envelope for overtone (decays faster)
      overtoneGain.gain.setValueAtTime(0, startTime);
      overtoneGain.gain.linearRampToValueAtTime(0.15, startTime + 0.01);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.2);
      
      osc.connect(oscGain);
      overtone.connect(overtoneGain);
      
      oscGain.connect(ctx.destination);
      overtoneGain.connect(ctx.destination);
      
      osc.start(startTime);
      overtone.start(startTime);
      
      osc.stop(startTime + 0.6);
      overtone.stop(startTime + 0.3);
    };

    // "Ding ding!" (DANA style)
    playBell(987.77, now);       // B5
    playBell(1318.51, now + 0.15); // E6

  } catch (e) {
    console.warn("Audio synthesis failed:", e);
  }
};
