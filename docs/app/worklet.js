const STATS_EVERY = 12000;

registerProcessor('unscore', class extends AudioWorkletProcessor {
  constructor({ processorOptions: { module, strength } }) {
    super();
    this.engine = new WebAssembly.Instance(module).exports;
    this.hop = this.engine.hop();
    const pointers = [0, 1].map((c) => [this.engine.input(c), this.engine.output(c)]);
    const memory = this.engine.memory.buffer;
    this.input = pointers.map(([p]) => new Float32Array(memory, p, this.hop));
    this.output = pointers.map(([, p]) => new Float32Array(memory, p, this.hop));
    this.strength = strength;
    this.filled = 0;
    this.sinceStats = 0;
    this.busyMs = 0;
    this.power = [0, 0];
    this.alive = true;
    this.port.onmessage = ({ data }) => {
      if ('strength' in data) this.strength = data.strength;
      if (data.reset) this.engine.reset();
      if (data.stop) this.alive = false;
    };
    this.port.postMessage({ ready: true });
  }

  process([source], [target]) {
    const frames = target[0].length;
    for (let done = 0; done < frames; ) {
      const count = Math.min(frames - done, this.hop - this.filled);
      for (let c = 0; c < 2; c++) {
        const from = source[c] ?? source[0];
        const slot = this.input[c].subarray(this.filled, this.filled + count);
        if (from) slot.set(from.subarray(done, done + count));
        else slot.fill(0);
        target[c]?.set(this.output[c].subarray(this.filled, this.filled + count), done);
      }
      done += count;
      this.filled += count;
      if (this.filled === this.hop) this.runHop();
    }
    return this.alive;
  }

  runHop() {
    const started = Date.now();
    this.engine.process(this.strength);
    this.busyMs += Date.now() - started;
    this.power = this.power.map((sum, kind) => sum + this.engine.level(kind) ** 2 * this.hop);
    this.filled = 0;
    this.sinceStats += this.hop;
    if (this.sinceStats < STATS_EVERY) return;
    const [input, voice] = this.power.map((sum) => Math.sqrt(sum / this.sinceStats));
    this.port.postMessage({
      input,
      voice,
      load: this.busyMs / ((this.sinceStats / sampleRate) * 1000),
    });
    this.sinceStats = 0;
    this.busyMs = 0;
    this.power = [0, 0];
  }
});
