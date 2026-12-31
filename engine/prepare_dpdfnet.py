import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper, shape_inference


def main(source, target, state_target):
    model = onnx.load(source)
    meta = {p.key: p.value for p in model.metadata_props}
    state = np.zeros(int(meta["state_size"]), "<f4")
    norms = [float(v) for key in ("erb_norm_init", "spec_norm_init") for v in meta[key].split(",")]
    state[: len(norms)] = norms
    state.tofile(state_target)

    graph = shape_inference.infer_shapes(model).graph
    values = [*graph.input, *graph.value_info, *graph.output]
    shapes = {v.name: [d.dim_value for d in v.type.tensor_type.shape.dim] for v in values}
    weights = {t.name: numpy_helper.to_array(t) for t in graph.initializer}
    constants, nodes = [], []

    def constant(name, value):
        constants.append(numpy_helper.from_array(np.asarray(value), name))
        return name

    for n in graph.node:
        attributes = {a.name: helper.get_attribute_value(a) for a in n.attribute}
        if n.op_type == "Conv" and len(shapes[n.input[0]]) == 4:
            batch, channels, height, width = shapes[n.input[0]]
            kernel = weights[n.input[1]]
            outputs, per_group, tall, wide = kernel.shape
            assert height == tall and (height == 1 or attributes["group"] == 1)
            assert attributes["pads"][0] == attributes["pads"][2] == 0
            name = n.output[0]
            flat = constant(f"{name}_flat", np.array([batch, channels * height, width], "i8"))
            back = constant(f"{name}_back", np.array(shapes[name], "i8"))
            narrow = constant(f"{name}_kernel", kernel.reshape(outputs, per_group * tall, wide))
            nodes += [
                helper.make_node("Reshape", [n.input[0], flat], [f"{name}_in"]),
                helper.make_node(
                    "Conv", [f"{name}_in", narrow, *n.input[2:]], [f"{name}_out"],
                    kernel_shape=[wide], strides=attributes["strides"][1:], group=attributes["group"],
                    pads=[attributes["pads"][1], attributes["pads"][3]],
                ),
                helper.make_node("Reshape", [f"{name}_out", back], [name]),
            ]
        elif n.op_type == "Pad" and attributes.get("mode") == b"reflect":
            before, after = np.split(weights[n.input[1]], 2)
            assert not before.any() and list(after) == [0, 0, 0, 1]
            last = shapes[n.input[0]][3]
            start = constant(f"{n.output[0]}_start", np.array([last - 2], "i8"))
            end = constant(f"{n.output[0]}_end", np.array([last - 1], "i8"))
            axis = constant(f"{n.output[0]}_axis", np.array([3], "i8"))
            nodes += [
                helper.make_node("Slice", [n.input[0], start, end, axis], [f"{n.output[0]}_mirror"]),
                helper.make_node("Concat", [n.input[0], f"{n.output[0]}_mirror"], [n.output[0]], axis=3),
            ]
        else:
            nodes.append(n)

    renamed = {graph.input[1].name: "cache_in_0", graph.output[1].name: "cache_out_0"}
    for n in nodes:
        n.input[:] = [renamed.get(i, i) for i in n.input]
        n.output[:] = [renamed.get(o, o) for o in n.output]
    for v in (graph.input[1], graph.output[1]):
        v.name = renamed[v.name]
    del graph.node[:], graph.value_info[:]
    graph.node.extend(nodes)
    graph.initializer.extend(constants)
    model.graph.CopyFrom(graph)
    onnx.checker.check_model(model)
    onnx.save(model, target)


main(*sys.argv[1:4])
