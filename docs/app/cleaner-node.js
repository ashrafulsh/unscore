globalThis.UnscoreCleaner ??= (() => {
  const OVERLOAD = 0.7;
  const FAILING = 0.9;
  const OVERLOAD_REPORTS = 12;
  const FAILING_WEIGHT = 6;
  const SIZES = ['d', 's', 't'];
  const FIRST_RETRY_MS = 60000;
  const home = document.currentScript?.src;
  const url = (path) => globalThis.chrome?.runtime?.getURL?.(path) ?? new URL(path, home).href;
  const modules = {};
  const compile = (size) =>
    (modules[size] ??= fetch(url(`engine/${size}.wasm`))
      .then((response) => response.arrayBuffer())
      .then((bytes) => WebAssembly.compile(bytes)));
  const worklets = new WeakMap();
  const register = (context) => {
    if (!worklets.has(context)) worklets.set(context, context.audioWorklet.addModule(url('worklet.js')));
    return worklets.get(context);
  };

  return class UnscoreCleaner {
    constructor(context) {
      this.context = context;
      this.input = new GainNode(context);
      this.output = new GainNode(context);
      this.input.connect(this.output);
      this.node = null;
      this.size = null;
      this.overloaded = 0;
      this.stepsDown = 0;
      this.retryAt = Infinity;
      this.retryMs = FIRST_RETRY_MS;
      this.previewing = false;
      this.settings = { enabled: false, strength: 1, quality: 'auto' };
      this.stats = { input: 0, voice: 0, load: 0 };
      this.pending = Promise.resolve();
    }

    apply(settings) {
      Object.assign(this.settings, settings);
      this.sendStrength();
      this.pending = this.pending.catch(() => {}).then(() => this.rewire());
      return this.pending;
    }

    preview(on) {
      this.previewing = on;
      this.sendStrength();
    }

    reset() {
      this.node?.port.postMessage({ reset: true });
    }

    get strength() {
      return this.previewing ? 0 : this.settings.strength;
    }

    sendStrength() {
      this.node?.port.postMessage({ strength: this.strength });
    }

    async rewire() {
      const { enabled, quality } = this.settings;
      const size = !enabled ? null : quality === 'light' ? 't' : SIZES[this.stepsDown];
      if (size === this.size) return;
      let node = null;
      if (size) {
        const [module] = await Promise.all([compile(size), register(this.context)]);
        node = new AudioWorkletNode(this.context, 'unscore', {
          outputChannelCount: [2],
          processorOptions: { module, strength: this.strength },
        });
        await new Promise((resolve, reject) => {
          node.port.onmessage = ({ data }) => (data.ready ? resolve() : this.onStats(data));
          node.onprocessorerror = () => reject(new Error('The page does not allow the engine to run'));
        });
      }
      this.input.disconnect();
      this.node?.port.postMessage({ stop: true });
      this.node?.disconnect();
      if (node) this.input.connect(node).connect(this.output);
      else this.input.connect(this.output);
      this.node = node;
      this.size = size;
      this.stats = { input: 0, voice: 0, load: 0 };
    }

    onStats(stats) {
      this.stats = stats;
      const weight = stats.load > FAILING ? FAILING_WEIGHT : 1;
      this.overloaded = stats.load > OVERLOAD ? this.overloaded + weight : 0;
      if (this.overloaded >= OVERLOAD_REPORTS && this.size !== SIZES.at(-1)) {
        this.stepsDown = SIZES.indexOf(this.size) + 1;
        this.retryAt = Date.now() + this.retryMs;
        this.retryMs *= 2;
      } else if (this.stepsDown && Date.now() > this.retryAt) {
        this.stepsDown--;
        this.retryAt = this.stepsDown ? Date.now() + this.retryMs : Infinity;
      } else return;
      this.overloaded = 0;
      this.apply({});
    }
  };
})();
