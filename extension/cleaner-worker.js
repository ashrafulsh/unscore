let engine = null;

onmessage = async ({ data: { id, module, left, right, strength } }) => {
  engine ??= (await WebAssembly.instantiate(module)).exports;
  const hop = engine.hop();
  const pointers = [engine.input(0), engine.input(1), engine.output(0), engine.output(1)];
  const [inLeft, inRight, outLeft, outRight] = pointers.map((p) => new Float32Array(engine.memory.buffer, p, hop));
  engine.reset();
  for (let at = 0; at < left.length; at += hop) {
    for (const [slot, source] of [[inLeft, left], [inRight, right]]) {
      slot.fill(0);
      slot.set(source.subarray(at, at + hop));
    }
    engine.process(strength);
    left.set(outLeft.subarray(0, left.length - at), at);
    right.set(outRight.subarray(0, right.length - at), at);
  }
  postMessage({ id, left, right }, [left.buffer, right.buffer]);
};
