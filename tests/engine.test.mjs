import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const path = (name) => new URL(name, import.meta.url);
const floats = (name) => new Float32Array(new Uint8Array(readFileSync(path(name))).buffer);
const rms = (x) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);
const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-3);

async function load(size) {
  const bytes = readFileSync(path(`../extension/engine/${size}.wasm`));
  const { instance, module } = await WebAssembly.instantiate(bytes);
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  const e = instance.exports;
  const hop = e.hop();
  const view = (pointer) => new Float32Array(e.memory.buffer, pointer, hop);
  return {
    hop,
    level: e.level,
    delay: e.delay(),
    reset: e.reset,
    run(left, right, strength = 1) {
      const out = [new Float32Array(left.length), new Float32Array(left.length)];
      let busy = 0;
      for (let i = 0; i + hop <= left.length; i += hop) {
        view(e.input(0)).set(left.subarray(i, i + hop));
        view(e.input(1)).set(right.subarray(i, i + hop));
        busy += e.process(strength);
        out[0].set(view(e.output(0)), i);
        out[1].set(view(e.output(1)), i);
      }
      return { out, busy };
    },
  };
}

const input = floats('fixtures/input.f32');

for (const size of ['t', 's', 'd']) {
  if (size !== 'd') test(`${size}: mono output matches ONNX Runtime`, async () => {
    const { out } = (await load(size)).run(input, input);
    const expected = floats(`fixtures/expected_${size}.f32`);
    const error = expected.map((v, i) => v - out[0][i]);
    const snr = 20 * Math.log10(rms(expected) / rms(error));
    assert.ok(snr > 18, `SNR ${snr.toFixed(1)} dB`);
    assert.ok(same(out[0], out[1]));
  });

  test(`${size}: removal does not depend on the player volume`, async () => {
    const loud = (await load(size)).run(input, input).out[0];
    const quiet = (await load(size)).run(...Array(2).fill(input.map((v) => v * 0.05))).out[0];
    const error = loud.map((v, i) => v - quiet[i] * 20);
    assert.ok(rms(error) < 0.05 * rms(loud), `error ${(rms(error) / rms(loud)).toFixed(3)}`);
  });

  test(`${size}: reset forgets the previous audio`, async () => {
    const engine = await load(size);
    const first = engine.run(input, input).out[0];
    engine.reset();
    assert.ok(same(engine.run(input, input).out[0], first));
  });

  test(`${size}: strength 0 returns the original, delayed`, async () => {
    const engine = await load(size);
    const right = input.map((v, i) => 0.3 * v + 0.05 * Math.sin(i / 9));
    const { out } = engine.run(input, right, 0);
    const delay = engine.delay;
    for (let i = 4096; i < 20000; i++) {
      assert.ok(Math.abs(out[0][i] - input[i - delay]) < 1e-4);
      assert.ok(Math.abs(out[1][i] - right[i - delay]) < 1e-4);
    }
  });

  test(`${size}: sleeps on silence, wakes on sound, survives bad samples`, async () => {
    const engine = await load(size);
    const silence = new Float32Array(48000 * 3);
    const slept = engine.run(silence, silence);
    assert.ok(slept.busy <= 48000 / engine.hop + 1, `ran ${slept.busy} hops`);
    assert.equal(rms(slept.out[0].subarray(100000)), 0);
    const broken = input.slice();
    broken[5000] = NaN;
    broken[6000] = Infinity;
    const woke = engine.run(broken, broken);
    assert.ok(woke.busy > 0);
    assert.ok(woke.out[0].every(Number.isFinite));
    assert.ok(engine.level(0) > 0);
  });
}

function pcm(name) {
  const bytes = readFileSync(path(`media/${name}.wav`));
  const channels = bytes.readUInt16LE(22);
  const samples = new Int16Array(new Uint8Array(bytes.subarray(44)).buffer);
  return Array.from({ length: 2 }, (_, c) =>
    Float32Array.from({ length: samples.length / channels }, (_, i) => samples[i * channels + (c % channels)] / 32768));
}

async function voiceLost(size) {
  const [voice] = pcm('voice');
  const engine = await load(size);
  const mix = pcm('music').map((music) => voice.map((v, i) => 0.5 * v + (music[i] ?? 0)));
  const { out } = engine.run(...mix);
  const frame = 1024;
  const energies = (x, from) => Array.from({ length: Math.floor((voice.length - engine.delay) / frame) }, (_, f) =>
    x.subarray(from + f * frame, from + (f + 1) * frame).reduce((sum, v) => sum + v * v, 0));
  const [said, heard] = [energies(voice.map((v) => 0.5 * v), 0), energies(out[0], engine.delay)];
  const loudest = Math.max(...said);
  const spoken = said.map((e, f) => [e, heard[f]]).filter(([e]) => e > loudest / 300);
  return spoken.filter(([e, h]) => h < e / 10).length / spoken.length;
}

test('two models together lose far less of a voice under louder music', async () => {
  const [one, both] = [await voiceLost('s'), await voiceLost('d')];
  console.log({ one, both });
  assert.ok(both < 0.6 * one, `lost ${one.toFixed(2)} alone, ${both.toFixed(2)} together`);
});

test('a slow computer steps down to a smaller model and tries again later', () => {
  let now = 0;
  const world = { document: {}, GainNode: class { connect() {} }, Date: { now: () => now } };
  world.globalThis = world;
  runInNewContext(readFileSync(path('../extension/cleaner-node.js'), 'utf8'), world);
  const cleaner = new world.UnscoreCleaner({});
  const sizes = ['d', 's', 't'];
  cleaner.size = 'd';
  cleaner.apply = () => (cleaner.size = sizes[cleaner.stepsDown]);
  const report = (load, times) => {
    for (let i = 0; i < times; i++) cleaner.onStats({ load });
    return cleaner.size;
  };
  assert.equal(report(0.6, 40), 'd');
  assert.equal(report(1, 1), 'd');
  assert.equal(report(1, 1), 's');
  assert.equal(report(0.8, 11), 's');
  assert.equal(report(0.8, 1), 't');
  assert.equal(report(1, 40), 't');
  now = 119000;
  assert.equal(report(0.1, 40), 't');
  now = 121000;
  assert.equal(report(0.1, 1), 's');
  assert.equal(report(0.1, 40), 's');
  now = 400000;
  assert.equal(report(0.1, 1), 'd');
});
