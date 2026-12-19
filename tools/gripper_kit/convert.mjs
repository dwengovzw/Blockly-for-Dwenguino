// Makes the model and the measures of the Grip->IT kit's grippers for the simulator (REFACTORING_PLAN.md A17.2, A17.3).
//
// Source: the interactive building instructions on dwengo.org (https://dwengo.org/static/assembly_viewer/),
// which hold every part as a small GLB and its place in the assembled gripper. Download, into one folder:
//   steps/linkage.json and steps/rotational.json            as  <folder>/linkage.json, <folder>/rotational.json
//   models/<gripper>/instances.json and every .glb it names  as  <folder>/models/<gripper>/...
// and the flexible rotating arm, which the building instructions do not hold, from the kit's sheets
// (github.com/dwengovzw/learning_content, .../gripit/fiches/0040_rotational_gripper/final_designs/):
//   compliant_rotational_geared_arm_v2.stl                    as  <folder>/compliant_rotational_geared_arm_v2.stl
// and run:  node tools/gripper_kit/convert.mjs <folder>
//
// It writes
//   Blockly-for-Dwenguino/DwenguinoIDE/models/gripper_kit.glb          the parts, merged by what moves together
//   Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/kit_geometry.ts   pivots, poses, contact boxes
//
// Frames. Lengths are metres. A finger's frame has its origin on the gripper's axis, on the face of the
// connection plate the finger is screwed to; x points outwards along the finger's base, y to the wrist
// (the fingers hang down, to -y), z along the axes the finger's parts turn about.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source) {
    throw new Error("Give the folder with the downloaded building instructions.");
}
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MODEL_OUT = join(root, "Blockly-for-Dwenguino/DwenguinoIDE/models/gripper_kit.glb");
const DATA_OUT = join(root, "Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/gripper/kit_geometry.ts");
const MM = 0.001;

// ---------- small matrix helpers (4x4, column-major, as three.js and glTF) ----------
const mul = (a, b) => {
    const out = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[4 * c + r] += a[4 * k + r] * b[4 * c + k];
    return out;
};
/** The inverse of a matrix that only turns and moves. */
const inverseRigid = (m) => {
    const out = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
    for (let r = 0; r < 3; r++) out[12 + r] = -(out[r] * m[12] + out[4 + r] * m[13] + out[8 + r] * m[14]);
    return out;
};
const apply = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const scaled = (a, s) => a.map((v) => v * s);

function readGlb(path) {
    const buffer = readFileSync(path);
    const jsonLength = buffer.readUInt32LE(12);
    const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString("utf8"));
    const binStart = 20 + jsonLength + 8;
    const read = (index) => {
        const accessor = json.accessors[index];
        const view = json.bufferViews[accessor.bufferView];
        const offset = binStart + (view.byteOffset || 0) + (accessor.byteOffset || 0);
        const size = { SCALAR: 1, VEC3: 3 }[accessor.type];
        const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[accessor.componentType];
        return new Type(buffer.buffer.slice(buffer.byteOffset + offset, buffer.byteOffset + offset + accessor.count * size * Type.BYTES_PER_ELEMENT));
    };
    const primitive = json.meshes[0].primitives[0];
    const positions = read(primitive.attributes.POSITION);
    const indices = primitive.indices !== undefined ? read(primitive.indices) : Uint32Array.from({ length: positions.length / 3 }, (_, k) => k);
    return { positions, indices };
}

// ---------- which part belongs to what moves together ----------
// The first rule that matches the start of a part's id decides. `null`: the part is left out
// (threaded inserts sit inside the printed parts and are not seen).
const RULES = {
    linkage: [
        ["ruthex_", null], ["m2_5_threaded_insert", null],
        ["bayonet_screw_connector", "plate"],
        ["base_v5", "base"], ["servo", "base"], ["socket_head_cap_screw_iso_iso_4762_m3_x_6", "base"], ["socket_head_cap_screw_iso_iso_4762_m2_x_6", "linkage.base"],
        ["spur_gear_iso_iso_spur_gear_1m_10t", "linkage.gear"], ["socket_head_cap_screw_iso_iso_4762_m2_5_x_5", "linkage.gear"],
        ["geared_arm", "linkage.arm"], ["non_geared_link", "linkage.link"],
        ["finger_link_v3", "linkage.carrier"], ["socket_head_cap_screw_iso_iso_4762_m5_x_8", "linkage.carrier"],
        ["finger_v1_dovetail_connector", "tip"], ["finger_extension_v3", "tip"],
        ["finger_sensor_board", "sensor"], ["sensor_sleeve_v4_tpu_cover", "cap"], ["sensor_sleeve_v4", "sensor"],
    ],
    rotational: [
        ["ruthex_", null], ["m2_5_threaded_insert", null],
        ["bayonet_screw_connector", null],
        ["base_v5", null], ["servo", null], ["socket_head_cap_screw_iso_iso_4762_m3_x_6", null], ["socket_head_cap_screw_iso_iso_4762_m2_x_10", "rotational.base"],
        ["spur_gear_iso_iso_spur_gear_1m_14t", "rotational.gear"], ["socket_head_cap_screw_iso_iso_4762_m2_5_x_4", "rotational.gear"],
        // The large gear only passes the turning on: it sits on its own bolt between the servo's gear and the gear of the arm.
        ["spur_gear_large_d25", "rotational.idler"], ["spacer_for_large_spur_gear", "rotational.idler"], ["ridgid_rotational_geared_arm", "rotational.rotor"],
        ["socket_head_cap_screw_iso_iso_4762_m5_x_12", "rotational.rotor"],
        ["finger_v1_dovetail_connector", null], ["finger_extension_v3", null],
        ["finger_sensor_board", null], ["sensor_sleeve_v4_tpu_cover", null], ["sensor_sleeve_v4", null],
    ],
};
// The M4 bolts are the axes the parts turn about. Per gripper: the bolt at each axis, and what
// the bolt and its nut move with.
const AXES = {
    linkage: { armOnBase: ["m4_x_20_20c-2", "linkage.base"], linkOnBase: ["m4_x_20_20c-4", "linkage.base"], armOnCarrier: ["m4_x_20_20c-3", "linkage.carrier"], linkOnCarrier: ["m4_x_20_20c-1", "linkage.carrier"] },
    rotational: { idlerOnBase: ["m4_x_25_25c-1", "rotational.base"], rotorOnBase: ["m4_x_25_25c-2", "rotational.base"] },
};
/** The parts that can touch an object or each other, by the start of their id: each gets a box. */
const TOUCHING = ["bayonet_screw_connector", "base_v5", "servo", "geared_arm", "non_geared_link", "finger_link_v3", "ridgid_rotational_geared_arm",
    "spur_gear_large_d25", "finger_v1_dovetail_connector", "finger_extension_v3", "sensor_sleeve_v4_tpu_cover", "sensor_sleeve_v4"];

const meshes = new Map(); // "<group>.<colour>" -> { positions: number[], indices: number[] }
const boxes = [];
const data = {};

function addMesh(name, geometry, matrix) {
    const mesh = meshes.get(name) ?? { positions: [], indices: [] };
    meshes.set(name, mesh);
    const first = mesh.positions.length / 3;
    for (let k = 0; k < geometry.positions.length; k += 3) {
        mesh.positions.push(...apply(matrix, [geometry.positions[k], geometry.positions[k + 1], geometry.positions[k + 2]]).map((v) => v * MM));
    }
    for (const index of geometry.indices) {
        mesh.indices.push(first + index);
    }
}

/** A binary STL as positions and indices, its points snapped to a grid of `grid` mm so that a fine print file becomes a light model. */
function readStl(path, grid) {
    const buffer = readFileSync(path);
    const count = buffer.readUInt32LE(80);
    if (buffer.length !== 84 + 50 * count) throw new Error(`${path} is not a binary STL`);
    const seen = new Map();
    const positions = [], indices = [];
    for (let t = 0; t < count; t++) {
        const corner = [];
        for (let v = 0; v < 3; v++) {
            const p = [0, 1, 2].map((a) => Math.round(buffer.readFloatLE(84 + 50 * t + 12 + 12 * v + 4 * a) / grid));
            const key = `${p[0]},${p[1]},${p[2]}`;
            if (!seen.has(key)) { seen.set(key, positions.length / 3); positions.push(p[0] * grid, p[1] * grid, p[2] * grid); }
            corner.push(seen.get(key));
        }
        if (corner[0] !== corner[1] && corner[1] !== corner[2] && corner[0] !== corner[2]) indices.push(...corner);
    }
    return { positions, indices };
}

/**
 * The flexible rotating arm: a finger of its own (a triangle of two thin walls with ribs between
 * them) that takes the place of the rigid arm and its tip. Its file has the gear's axis along x
 * through the origin and the finger along +y. It is kept in a frame of its own, the "arm frame":
 * origin on the gear's axis, y along the finger, x across it (the walls are at -x and +x), z along the
 * axis; `armMatrix` (the rigid arm's place in the finger's frame) gives where the axis is.
 */
function addFlexibleArm(armMatrix) {
    const stl = readStl(join(source, "compliant_rotational_geared_arm_v2.stl"), 0.3);
    // file (x, y, z) -> arm frame (z, y, -x), and along z to where the rigid arm sits on its bolt.
    const turn = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    const moved = [];
    for (let k = 0; k < stl.positions.length; k += 3) {
        const p = apply(turn, [stl.positions[k], stl.positions[k + 1], stl.positions[k + 2]]);
        p[2] += armMatrix[14];
        moved.push(...p);
        for (let a = 0; a < 3; a++) { low[a] = Math.min(low[a], p[a]); high[a] = Math.max(high[a], p[a]); }
    }
    addMesh("flexible.rotor.pink", { positions: moved, indices: stl.indices }, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    // The width of the finger at a few heights (its two walls come together at the tip).
    const widthAt = (y) => { let w = 0; for (let k = 0; k < moved.length; k += 3) if (Math.abs(moved[k + 1] - y) < 1) w = Math.max(w, Math.abs(moved[k])); return w; };
    const root = 12;
    data.flexible = {
        /** Along the finger: where the bending part starts, and the tip. */
        root: root * MM, tip: high[1] * MM,
        /** Half the finger's width at the root and at the tip, and the finger along the axis. */
        halfWidthRoot: widthAt(root) * MM, halfWidthTip: widthAt(high[1] - 1.5) * MM,
        zLow: low[2] * MM, zHigh: high[2] * MM,
    };
    console.log(`flexible arm: ${stl.indices.length / 3} triangles, ${JSON.stringify(data.flexible)}`);
}

for (const gripper of ["linkage", "rotational"]) {
    const config = JSON.parse(readFileSync(join(source, `${gripper}.json`), "utf8"));
    const instances = JSON.parse(readFileSync(join(source, "models", gripper, "instances.json"), "utf8"));
    const byId = new Map(instances.map((instance) => [instance.id, instance]));
    const ofFinger = new Set(config.finger.ids);
    const find = (ending) => {
        const found = instances.filter((instance) => instance.id.endsWith(ending) && ofFinger.has(instance.id));
        if (found.length !== 1) throw new Error(`${gripper}: ${found.length} parts end in ${ending}`);
        return found[0];
    };
    const colourOf = (id) => (config.catalog.find((entry) => id.startsWith(entry.match)) ?? { cat: "green" }).cat;
    const geometries = new Map();
    const geometry = (file) => geometries.get(file) ?? geometries.set(file, readGlb(join(source, "models", gripper, file))).get(file);
    const centreOf = (instance) => {
        // The middle of the part's box in the assembly.
        const g = geometry(instance.geom);
        const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
        for (let k = 0; k < g.positions.length; k += 3) {
            const p = apply(instance.matrix, [g.positions[k], g.positions[k + 1], g.positions[k + 2]]);
            for (let axis = 0; axis < 3; axis++) { low[axis] = Math.min(low[axis], p[axis]); high[axis] = Math.max(high[axis], p[axis]); }
        }
        return low.map((v, axis) => (v + high[axis]) / 2);
    };

    // The finger's frame, from the parts themselves.
    const base = [...ofFinger].map((id) => byId.get(id)).find((instance) => instance.id.startsWith("base_v5"));
    const origin = base.matrix.slice(12, 15);
    const tip = centreOf([...ofFinger].map((id) => byId.get(id)).find((instance) => instance.id.startsWith("finger_extension")));
    const axis = unit(config.finger.axis);
    const up = dot(sub(tip, origin), axis) < 0 ? axis : scaled(axis, -1);
    const baseCentre = sub(centreOf(base), origin);
    const outwards = unit(sub(baseCentre, scaled(up, dot(baseCentre, up))));
    const firstAxis = Object.values(AXES[gripper])[0][0];
    // A nut's own z axis is the line of its bolt: the axis the parts turn about.
    const nearestNut = instances.filter((i) => i.id.startsWith("hex_nut") && ofFinger.has(i.id)).sort((a, b) => Math.hypot(...sub(centreOf(a), centreOf(find(firstAxis)))) - Math.hypot(...sub(centreOf(b), centreOf(find(firstAxis)))))[0];
    const boltLine = unit(nearestNut.matrix.slice(8, 11));
    let z = unit(sub(boltLine, scaled(up, dot(boltLine, up))));
    const x = unit(cross(up, z));
    const xOut = dot(x, outwards) > 0 ? x : scaled(x, -1);
    z = cross(xOut, up);
    const frame = [...xOut, 0, ...up, 0, ...z, 0, ...origin, 1];
    const toFinger = inverseRigid(frame);
    console.log(`${gripper}: the finger's base lies ${(Math.acos(Math.min(1, dot(xOut, outwards))) * 180 / Math.PI).toFixed(1)} degrees off its turning plane`);

    const inFinger = (instance) => mul(toFinger, instance.matrix);
    const point = (instance) => apply(toFinger, centreOf(instance)).map((v) => v * MM);
    const dovetail = inFinger([...ofFinger].map((id) => byId.get(id)).find((instance) => instance.id.startsWith("finger_v1_dovetail_connector")));
    const tipFrame = dovetail;
    const toTip = inverseRigid(tipFrame);

    const groupOf = new Map();
    for (const [, [ending, group]] of Object.entries(AXES[gripper])) {
        const bolt = find(ending);
        groupOf.set(bolt.id, group);
        const nut = instances.filter((i) => i.id.startsWith("hex_nut") && ofFinger.has(i.id)).sort((a, b) => {
            const off = (n) => { const d = sub(centreOf(n), centreOf(bolt)); return Math.hypot(...sub(d, scaled(z, dot(d, z)))); };
            return off(a) - off(b);
        })[0];
        groupOf.set(nut.id, group);
    }
    const place = (instance, group) => {
        // The tip's parts are kept in the frame of the dovetail connector, which both grippers carry.
        const matrix = ["tip", "sensor", "cap"].includes(group) ? mul(toTip, inFinger(instance)) : inFinger(instance);
        addMesh(`${group}.${colourOf(instance.id)}`, geometry(instance.geom), matrix);
        if (TOUCHING.some((start) => instance.id.startsWith(start))) {
            const g = geometry(instance.geom);
            const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
            for (let k = 0; k < g.positions.length; k += 3) for (let a = 0; a < 3; a++) { low[a] = Math.min(low[a], g.positions[k + a]); high[a] = Math.max(high[a], g.positions[k + a]); }
            const centre = low.map((v, a) => (v + high[a]) / 2);
            const moved = mul(matrix, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...centre, 1]);
            boxes.push({ group, part: instance.id.replace(/-\d+$/, ""), half: low.map((v, a) => ((high[a] - v) / 2) * MM), matrix: moved.map((v, k) => (k >= 12 && k < 15 ? v * MM : v)) });
        }
    };
    for (const instance of instances) {
        const isPlate = instance.id.startsWith("bayonet_screw_connector");
        if (!ofFinger.has(instance.id) && !isPlate) continue;
        let group = groupOf.get(instance.id);
        if (group === undefined) {
            const rule = RULES[gripper].find(([start]) => instance.id.startsWith(start));
            if (!rule) throw new Error(`${gripper}: no rule for ${instance.id}`);
            group = rule[1];
        }
        if (group !== null) place(instance, group);
    }

    const xy = (p) => [p[0], p[1]];
    if (gripper === "linkage") {
        const a = point(find(AXES.linkage.armOnBase[0])), b = point(find(AXES.linkage.linkOnBase[0]));
        const c = point(find(AXES.linkage.armOnCarrier[0])), d = point(find(AXES.linkage.linkOnCarrier[0]));
        data.linkage = {
            armOnBase: xy(a), linkOnBase: xy(b), armOnCarrier: xy(c), linkOnCarrier: xy(d),
            gear: xy(point(instances.find((i) => i.id.startsWith("spur_gear_iso_iso_spur_gear_1m_10t") && ofFinger.has(i.id)))),
            tip: tipFrame.map((v, k) => (k >= 12 && k < 15 ? v * MM : v)),
        };
        data.base = "linkage";
    } else {
        const arm = instances.find((i) => i.id.startsWith("ridgid_rotational_geared_arm"));
        addFlexibleArm(mul(toFinger, arm.matrix));
        data.rotational = {
            // A gear's own origin lies on its axis (the box around its teeth is not centred on it): the
            // arm has its gear printed on, the large gear stands between it and the servo's gear.
            rotorOnBase: xy(apply(toFinger, arm.matrix.slice(12, 15)).map((v) => v * MM)),
            idler: xy(apply(toFinger, instances.find((i) => i.id.startsWith("spur_gear_large_d25")).matrix.slice(12, 15)).map((v) => v * MM)),
            gear: xy(point(instances.find((i) => i.id.startsWith("spur_gear_iso_iso_spur_gear_1m_14t") && ofFinger.has(i.id)))),
            tip: tipFrame.map((v, k) => (k >= 12 && k < 15 ? v * MM : v)),
        };
        // Both grippers stand on the same base: checked here, so that one copy of it is enough.
        const other = data.baseMatrix;
        const mine = inFinger(base);
        const worst = Math.max(...mine.map((v, k) => Math.abs(v - other[k])));
        if (worst > 0.05) throw new Error(`The base of the two grippers differs by ${worst}`);
    }
    if (gripper === "linkage") data.baseMatrix = inFinger(base);
    // Where the tip's pad is: the middle of the TPU cap in the tip's frame, and which way it faces.
    if (gripper === "linkage") {
        const cap = [...ofFinger].map((id) => byId.get(id)).find((instance) => instance.id.startsWith("sensor_sleeve_v4_tpu_cover"));
        data.pad = apply(toTip, apply(toFinger, centreOf(cap))).map((v) => v * MM);
    }
}
delete data.baseMatrix;
delete data.base;

// ---------- the model: one GLB, positions as 16-bit numbers in each mesh's own box ----------
const chunks = [];
const gltf = { asset: { version: "2.0", generator: "tools/gripper_kit/convert.mjs" }, extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"],
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
let offset = 0;
const push = (bytes, target) => {
    const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
    bytes.copy(padded);
    chunks.push(padded);
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    offset += padded.length;
    return gltf.bufferViews.length - 1;
};
let triangles = 0;
for (const [name, mesh] of [...meshes].sort(([a], [b]) => a.localeCompare(b))) {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < mesh.positions.length; k += 3) for (let a = 0; a < 3; a++) { low[a] = Math.min(low[a], mesh.positions[k + a]); high[a] = Math.max(high[a], mesh.positions[k + a]); }
    const span = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]);
    // Points that fall on the same 16-bit place become one.
    const seen = new Map();
    const remap = [];
    const quantised = [];
    for (let k = 0; k < mesh.positions.length; k += 3) {
        const q = [0, 1, 2].map((a) => Math.round(((mesh.positions[k + a] - low[a]) / span) * 65535));
        const key = q[0] * 4294967296 + q[1] * 65536 + q[2];
        if (!seen.has(key)) { seen.set(key, quantised.length / 3); quantised.push(...q); }
        remap.push(seen.get(key));
    }
    const indices = [];
    for (let k = 0; k < mesh.indices.length; k += 3) {
        const t = [remap[mesh.indices[k]], remap[mesh.indices[k + 1]], remap[mesh.indices[k + 2]]];
        if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) indices.push(...t);
    }
    const count = quantised.length / 3;
    const positionBytes = Buffer.alloc(count * 8);
    for (let k = 0; k < count; k++) for (let a = 0; a < 3; a++) positionBytes.writeUInt16LE(quantised[3 * k + a], 8 * k + 2 * a);
    const wide = count > 65535;
    const indexBytes = Buffer.alloc(indices.length * (wide ? 4 : 2));
    indices.forEach((index, k) => (wide ? indexBytes.writeUInt32LE(index, 4 * k) : indexBytes.writeUInt16LE(index, 2 * k)));
    const positionView = push(positionBytes, 34962);
    gltf.bufferViews[positionView].byteStride = 8;
    const indexView = push(indexBytes, 34963);
    gltf.accessors.push({ bufferView: positionView, componentType: 5123, normalized: true, count, type: "VEC3", min: [0, 0, 0], max: [65535, 65535, 65535] });
    gltf.accessors.push({ bufferView: indexView, componentType: wide ? 5125 : 5123, count: indices.length, type: "SCALAR" });
    gltf.meshes.push({ name, primitives: [{ attributes: { POSITION: gltf.accessors.length - 2 }, indices: gltf.accessors.length - 1 }] });
    gltf.nodes.push({ name, mesh: gltf.meshes.length - 1, translation: low, scale: [span, span, span] });
    gltf.scenes[0].nodes.push(gltf.nodes.length - 1);
    triangles += indices.length / 3;
}
gltf.buffers[0].byteLength = offset;
let json = Buffer.from(JSON.stringify(gltf), "utf8");
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const bin = Buffer.concat(chunks);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
const chunkHeader = (length, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(length, 0); b.writeUInt32LE(type, 4); return b; };
mkdirSync(dirname(MODEL_OUT), { recursive: true });
writeFileSync(MODEL_OUT, Buffer.concat([header, chunkHeader(json.length, 0x4e4f534a), json, chunkHeader(bin.length, 0x004e4942), bin]));

// ---------- the measures ----------
const round = (value) => Math.round(value * 1e7) / 1e7;
const tidy = (value) => (Array.isArray(value) ? value.map(tidy) : typeof value === "number" ? round(value) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, tidy(v)])) : value);
const text = `// Made by tools/gripper_kit/convert.mjs from the kit's building instructions: do not edit by hand.
// Lengths in metres, in a finger's frame (see that file); matrices are 4x4 by columns.

/** The parallelogram finger as it stands in the building instructions: its four axes (x, y), the servo's gear, and where the tip sits. */
export const LINKAGE_CAD = ${JSON.stringify(tidy(data.linkage))};

/** The finger with the rotating arm as it stands in the building instructions: the axes of the arm, of the large gear between and of the servo's gear. */
export const ROTATIONAL_CAD = ${JSON.stringify(tidy(data.rotational))};

/** The flexible rotating arm in its own frame (origin on its axis, y along the finger, x across it): where it bends from, its tip, half its width there, and its extent along the axis. */
export const FLEXIBLE_CAD = ${JSON.stringify(tidy(data.flexible))};

/** The middle of the soft cap, in the tip's frame. */
export const PAD_IN_TIP = ${JSON.stringify(tidy(data.pad))};

/** The meshes of the model file, each named "<what moves together>.<colour>". */
export const KIT_MESHES = ${JSON.stringify([...meshes.keys()].sort())};

/** A box around each part that can touch something: half its sizes, and its place in the frame of what it moves with. */
export const KIT_BOXES: { group: string; part: string; half: number[]; matrix: number[] }[] = ${JSON.stringify(tidy(boxes))};
`;
writeFileSync(DATA_OUT, text);
console.log(`${meshes.size} meshes, ${triangles} triangles, ${(12 + 16 + json.length + bin.length) / 1024 | 0} KB -> ${MODEL_OUT}`);
console.log(JSON.stringify(tidy({ linkage: data.linkage, rotational: data.rotational, pad: data.pad })));
