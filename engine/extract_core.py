import sys
import tempfile

import onnx

import fe_compile


def main(source, target):
    model = fe_compile.prepare(onnx.load(source))
    transforms = [n for n in model.graph.node if n.op_type == "DFT"]
    pad = next(n for n in model.graph.node if transforms[1].input[0] in n.output)
    spectrum, voice = transforms[0].output[0], pad.input[0]
    caches = [i.name for i in model.graph.input if i.name.startswith("cache_in_")][2:]
    with tempfile.NamedTemporaryFile(suffix=".onnx") as prepared:
        onnx.save(model, prepared.name)
        onnx.utils.extract_model(
            prepared.name,
            target,
            [spectrum, *caches],
            [voice, *[c.replace("_in_", "_out_") for c in caches]],
        )


main(*sys.argv[1:3])
