/** All sound is made in the browser, and stays off until the visitor asks for it. */
class Sound {
  on = false;
  private ctx?: AudioContext;
  private master!: GainNode;
  private humFilter!: BiquadFilterNode;
  private hum: OscillatorNode[] = [];
  private noise!: AudioBuffer;
  private readonly humNotes = [55, 55.4, 110.3];

  toggle() {
    try {
      this.ctx ??= this.start();
      this.on = !this.on;
      void this.ctx.resume();
      this.master.gain.setTargetAtTime(this.on ? 0.5 : 0, this.ctx.currentTime, 0.15);
    } catch {
      this.on = false;
    }
    return this.on;
  }

  /** A note that slides from one pitch to another while it fades out. */
  tone(from: number, to: number, seconds: number, volume: number, type: OscillatorType = 'sine') {
    if (!this.on || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + seconds);
    osc.connect(this.fadeOut(volume, seconds));
    osc.start();
    osc.stop(now + seconds);
  }

  /** A layer turns to metal: a rising scan, then a clunk. */
  build() {
    this.tone(140, 620, 0.7, 0.18, 'triangle');
    this.hiss(0.5, 0.3, 2600);
    setTimeout(() => {
      this.tone(190, 60, 0.18, 0.5, 'square');
      this.hiss(0.1, 0.6, 900);
    }, 850);
  }

  blast(power: number) {
    this.tone(170, 32, 1.1, 0.5 + power * 0.5);
    this.hiss(0.9, 0.4 + power * 0.4, 500);
  }

  /** The background hum rises while the core is being charged. */
  charge(level: number) {
    if (!this.on || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.humFilter.frequency.setTargetAtTime(180 + level * 1500, now, 0.05);
    this.hum.forEach((osc, i) =>
      osc.frequency.setTargetAtTime(this.humNotes[i] * (1 + level * 1.6), now, 0.05),
    );
  }

  private hiss(seconds: number, volume: number, pitch: number) {
    if (!this.on || !this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = pitch;
    source.connect(band).connect(this.fadeOut(volume, seconds));
    source.start(this.ctx.currentTime, 0, seconds);
  }

  private fadeOut(volume: number, seconds: number) {
    const gain = this.ctx!.createGain();
    const now = this.ctx!.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    gain.connect(this.master);
    return gain;
  }

  private start() {
    const ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    this.humFilter = ctx.createBiquadFilter();
    this.humFilter.type = 'lowpass';
    this.humFilter.frequency.value = 180;
    const humLevel = ctx.createGain();
    humLevel.gain.value = 0.16;
    this.humFilter.connect(humLevel).connect(this.master);
    this.hum = this.humNotes.map((note) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = note;
      osc.connect(this.humFilter);
      osc.start();
      return osc;
    });

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    return ctx;
  }
}

export const sound = new Sound();
