/**
 * The model file of the kit's grippers (REFACTORING_PLAN.md A17.2): read once and kept. The file
 * is a GLB as tools/gripper_kit/convert.mjs writes it: one mesh per group of parts that move
 * together and per colour, its points as 16-bit numbers in the mesh's own box. Only what that
 * tool writes is read here, which keeps a general loader out of the page.
 */
export interface KitMesh {
    /** "<group>.<colour>", as in KIT_MESHES. */
    name: string;
    /** x y z per point, in metres, in the frame of the group. */
    positions: Float32Array;
    /** Three points per triangle. */
    indices: Uint16Array | Uint32Array;
}

/** The meshes of a model file. Throws when the bytes are not such a file. */
export function parseKitModel(data: ArrayBuffer): KitMesh[] {
    const view = new DataView(data);
    if (data.byteLength < 28 || view.getUint32(0, true) !== 0x46546c67) {
        throw new Error("Not a model file");
    }
    const jsonLength = view.getUint32(12, true);
    // The tool writes plain ASCII.
    let text = "";
    for (const code of new Uint8Array(data, 20, jsonLength)) {
        text += String.fromCharCode(code);
    }
    const json = JSON.parse(text);
    const binStart = 20 + jsonLength + 8;
    const place = (index: number) => {
        const accessor = json.accessors[index];
        const bufferView = json.bufferViews[accessor.bufferView];
        return { accessor, offset: binStart + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0), stride: bufferView.byteStride ?? 0 };
    };
    return json.nodes.map((node: any): KitMesh => {
        const primitive = json.meshes[node.mesh].primitives[0];
        const points = place(primitive.attributes.POSITION);
        const stride = points.stride || 6;
        const positions = new Float32Array(3 * points.accessor.count);
        for (let k = 0; k < points.accessor.count; k++) {
            for (let axis = 0; axis < 3; axis++) {
                positions[3 * k + axis] = node.translation[axis] + (view.getUint16(points.offset + k * stride + 2 * axis, true) / 65535) * node.scale[axis];
            }
        }
        const list = place(primitive.indices);
        const wide = list.accessor.componentType === 5125;
        const indices = wide ? new Uint32Array(list.accessor.count) : new Uint16Array(list.accessor.count);
        for (let k = 0; k < indices.length; k++) {
            indices[k] = wide ? view.getUint32(list.offset + 4 * k, true) : view.getUint16(list.offset + 2 * k, true);
        }
        return { name: node.name, positions, indices };
    });
}

let loading: Promise<KitMesh[]> | null = null;

/** The kit's meshes: fetched the first time, and the same ones after that. */
export function loadKitModel(url: string): Promise<KitMesh[]> {
    if (!loading) {
        loading = fetch(url)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`The model file gave ${response.status}`);
                }
                return response.arrayBuffer();
            })
            .then(parseKitModel)
            .catch((error) => {
                // A failed load is tried again the next time.
                loading = null;
                throw error;
            });
    }
    return loading;
}
