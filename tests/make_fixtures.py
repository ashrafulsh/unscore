from pathlib import Path

import numpy as np
import onnxruntime

ROOT = Path(__file__).resolve().parent.parent
rate, length = 48000, 23040
t = np.arange(length) / rate
rng = np.random.default_rng(7)
pitch = 140 + 20 * np.sin(2 * np.pi * 3 * t)
phase = 2 * np.pi * np.cumsum(pitch) / rate
speech = sum(np.sin(k * phase) / k for k in range(1, 25)) * (0.5 + 0.5 * np.sin(2 * np.pi * 4 * t))
music = sum(np.sin(2 * np.pi * f * t) for f in (261.6, 329.6, 392.0, 523.3))
signal = (0.1 * speech + 0.05 * music + 0.002 * rng.standard_normal(length)).astype("<f4")
signal.tofile(ROOT / "tests/fixtures/input.f32")

for size in "ts":
    session = onnxruntime.InferenceSession(str(ROOT / f"engine/models/fe_{size}.onnx"))
    inputs = session.get_inputs()
    hop = inputs[0].shape[1]
    state = {i.name: np.zeros(i.shape, "f4") for i in inputs[1:]}
    out = []
    for start in range(0, length - hop + 1, hop):
        result = session.run(None, {inputs[0].name: signal[None, start : start + hop], **state})
        out.append(result[0][0])
        state = {i.name: v for i, v in zip(inputs[1:], result[1:])}
    np.concatenate(out).astype("<f4").tofile(ROOT / f"tests/fixtures/expected_{size}.f32")
