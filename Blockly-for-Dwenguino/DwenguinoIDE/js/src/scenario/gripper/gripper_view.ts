/**
 * The picture of a kit gripper and the object under it in 3D (REFACTORING_PLAN.md A17.2 to A17.6): the
 * gripper on the end of the arm, the object (a soft one with the shape it has now) and the target on the table.
 * It only draws: where the parts are comes from gripper_kit.ts, and what happens from the scene.
 * It draws when something changed, not all the time. The user turns it with the pointer, with the
 * arrow keys, or takes one of the fixed views (A17.7).
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { FLEXIBLE_HINGES, flexiblePieces, gripperPose, type GripperConfig } from "./gripper_kit.ts";
import type { SceneState } from "./gripper_scene.ts";
import type { KitMesh } from "./kit_model.ts";
import { ARM } from "./pick_place.ts";

/** The piece of the arm that is drawn above the gripper's plate: where it starts above the plate's lower face, and its length (metres). */
const ARM_FROM = 0.004, ARM_LENGTH = 0.25;

/** Where the camera looks at, and where it stands for each fixed view (metres). */
const LOOK_AT = [0.075, 0.12, 0] as const;
export const VIEWS = {
    start: [0.37, 0.3, 0.6],
    front: [0.075, 0.16, 0.78],
    side: [0.86, 0.16, 0],
    top: [0.075, 0.95, 0.001],
} as const;
export type ViewName = keyof typeof VIEWS;
/** A press of an arrow key turns the picture this far (radians); + and - bring it this much nearer or farther. */
const KEY_TURN = Math.PI / 12, KEY_ZOOM = 1.2;

/** The colours of the printed kit, as its building instructions show them. */
const COLOURS: Record<string, number> = {
    green: 0x3fa34d, purple: 0x6a4fe0, pink: 0xf0607f, orange: 0xf7931e, maroon: 0x9d2235, tpu: 0x2a2a2a, metal: 0x9aa3ab, servo: 0x1f4fe0, pcb: 0x7fc4a0,
};

/** The colour of each soft object; one that is not named here is drawn as the sponge. */
const SOFT_COLOURS: Record<string, number> = { sponge: 0xf2cf4a, strawberry: 0xd4283c, cup: 0xf4f1e8 };

/** A soft object in the picture: a surface between its points, which follows them. */
interface SoftPicture {
    name: string;
    mesh: THREE.Mesh;
    /** Which way is out at each point, at rest: the surface lies this way from the points. */
    out: Float32Array;
    /** Per triangle of the surface: its longest side at the start. */
    sides: Float32Array;
}

/** A triangle of a soft object's surface whose side got this many times longer is torn: it is left out. */
const TORN = 2.5;

/** The group of the model that bends: the flexible finger. */
const BENDS = "flexible.rotor";
/** Around a place where the flexible finger bends, its points go over from one piece to the next within this distance (metres). */
const BEND_ZONE = 0.005;

/** A flexible finger in the picture: its own copy of the points, moved when the finger bends. */
interface BentFinger {
    geometry: THREE.BufferGeometry;
    rest: Float32Array;
    bend: string;
}

/** The longest side of the triangle that starts at `at` in the list, between these points. */
function longestSide(points: ArrayLike<number>, triangles: readonly number[], at: number): number {
    let longest = 0;
    for (let side = 0; side < 3; side++) {
        const a = 3 * triangles[at + side], b = 3 * triangles[at + ((side + 1) % 3)];
        longest = Math.max(longest, Math.hypot(points[a] - points[b], points[a + 1] - points[b + 1], points[a + 2] - points[b + 2]));
    }
    return longest;
}

export default class GripperView {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.01, 10);
    private readonly controls: OrbitControls;
    private readonly gripper = new THREE.Group();
    private readonly geometries = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>();
    private readonly observer: ResizeObserver;
    /** Per finger and group of the model: what is drawn for it. */
    private shown = new Map<string, THREE.Group>();
    private bent = new Map<string, BentFinger>();
    private readonly object: THREE.Mesh;
    private soft: SoftPicture | null = null;
    private readonly target: THREE.Mesh;
    private frame = 0;

    private readonly container: HTMLElement;

    /** Throws when the browser has no WebGL. */
    constructor(container: HTMLElement, meshes: KitMesh[], label: string) {
        this.container = container;
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        const canvas = this.renderer.domElement;
        canvas.className = "sim_gripper_canvas";
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", label);
        // With the focus on the picture, the arrow keys turn it and + and - bring it nearer or farther.
        canvas.tabIndex = 0;
        canvas.addEventListener("keydown", (event) => {
            const turn: Record<string, [number, number]> = { ArrowLeft: [-KEY_TURN, 0], ArrowRight: [KEY_TURN, 0], ArrowUp: [0, -KEY_TURN], ArrowDown: [0, KEY_TURN] };
            if (turn[event.key]) {
                this.turn(turn[event.key][0], turn[event.key][1]);
            } else if (event.key === "+" || event.key === "=") {
                this.turn(0, 0, 1 / KEY_ZOOM);
            } else if (event.key === "-") {
                this.turn(0, 0, KEY_ZOOM);
            } else {
                return;
            }
            event.preventDefault();
        });
        container.appendChild(canvas);

        this.scene.background = new THREE.Color(0xf7f7f7);
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(0.3, 0.6, 0.4);
        this.scene.add(sun);
        // The table reaches from before the object to past the target.
        const table = new THREE.GridHelper(0.5, 10, 0xbdbdbd, 0xdcdcdc);
        table.position.set(0.075, 0, 0);
        this.scene.add(table);
        // Where the object has to go: a ring flat on the table.
        this.target = new THREE.Mesh(new THREE.RingGeometry(ARM.targetRadius * 0.85, ARM.targetRadius, 48), new THREE.MeshBasicMaterial({ color: 0x2e7d32, side: THREE.DoubleSide }));
        this.target.rotation.x = -Math.PI / 2;
        this.scene.add(this.target);
        // The end of the arm that carries the gripper.
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, ARM_LENGTH, 24), new THREE.MeshStandardMaterial({ color: 0x9e9e9e, metalness: 0.4, roughness: 0.5 }));
        arm.position.y = ARM_FROM + ARM_LENGTH / 2;
        this.gripper.add(arm);
        this.scene.add(this.gripper);
        this.object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xd9a75f, roughness: 0.8, flatShading: true }));
        this.object.add(new THREE.LineSegments(new THREE.EdgesGeometry(this.object.geometry), new THREE.LineBasicMaterial({ color: 0x7a5a2c })));
        this.scene.add(this.object);

        const materials = new Map<string, THREE.Material>();
        for (const mesh of meshes) {
            const cut = mesh.name.lastIndexOf(".");
            const group = mesh.name.slice(0, cut), colour = mesh.name.slice(cut + 1);
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
            geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
            if (!materials.has(colour)) {
                const metal = colour === "metal";
                // Flat faces: the parts are printed and machined shapes with sharp edges.
                materials.set(colour, new THREE.MeshStandardMaterial({ color: COLOURS[colour] ?? COLOURS.green, metalness: metal ? 0.7 : 0.05, roughness: metal ? 0.4 : 0.65, flatShading: true, side: THREE.DoubleSide }));
            }
            const parts = this.geometries.get(group) ?? [];
            parts.push({ geometry, material: materials.get(colour)! });
            this.geometries.set(group, parts);
        }

        this.camera.position.fromArray(VIEWS.start);
        this.controls = new OrbitControls(this.camera, canvas);
        this.controls.target.fromArray(LOOK_AT);
        this.controls.minDistance = 0.1;
        this.controls.maxDistance = 1.2;
        this.controls.update();
        this.controls.addEventListener("change", () => this.draw());
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(container);
        this.resize();
    }

    /** Shows this gripper and the object as the scene has them. */
    show(config: GripperConfig, state: SceneState): void {
        this.gripper.position.fromArray(state.wrist);
        this.target.position.set(state.target[0], 0.0005, state.target[1]);
        const { points, skin } = state.object;
        this.object.visible = !(points && skin);
        if (points && skin) {
            this.showSoft(state.object.name, points, skin);
        } else {
            this.dropSoft();
            const [sx, sy, sz] = state.object.size;
            this.object.scale.set(sx, sy, sz);
            this.object.position.fromArray(state.object.centre);
            this.object.quaternion.fromArray(state.object.rotation);
        }

        // The parts that have something to draw (the pieces of a flexible finger are drawn as one finger).
        const placed = gripperPose(config, state.angles, state.bends).filter((part) => this.geometries.has(part.group));
        const wanted = new Set(placed.map((part) => `${part.finger}/${part.group}`));
        for (const [key, object] of this.shown) {
            if (!wanted.has(key)) {
                this.gripper.remove(object);
                this.shown.delete(key);
                this.bent.get(key)?.geometry.dispose();
                this.bent.delete(key);
            }
        }
        for (const part of placed) {
            const key = `${part.finger}/${part.group}`;
            let object = this.shown.get(key);
            if (!object) {
                object = new THREE.Group();
                object.matrixAutoUpdate = false;
                for (const { geometry, material } of this.geometries.get(part.group) ?? []) {
                    if (part.group === BENDS) {
                        const own = geometry.clone();
                        const mesh = new THREE.Mesh(own, material);
                        // Its points move, so the box three.js keeps around it would be wrong.
                        mesh.frustumCulled = false;
                        object.add(mesh);
                        this.bent.set(key, { geometry: own, rest: (geometry.getAttribute("position").array as Float32Array), bend: "" });
                    } else {
                        object.add(new THREE.Mesh(geometry, material));
                    }
                }
                this.gripper.add(object);
                this.shown.set(key, object);
            }
            object.matrix.fromArray(part.matrix);
            const bent = this.bent.get(key);
            if (bent) {
                this.bend(bent, state.bends[part.finger] ?? []);
            }
        }
        this.draw();
    }

    /** Takes one of the fixed views. */
    look(view: ViewName): void {
        this.camera.position.fromArray(VIEWS[view]);
        this.controls.target.fromArray(LOOK_AT);
        this.controls.update();
        this.draw();
    }

    /** Turns the camera around what it looks at (radians: to the right, downwards) and moves it nearer or farther (a factor on its distance). */
    turn(right: number, down: number, farther = 1): void {
        const from = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
        from.theta += right;
        from.phi = Math.min(Math.PI / 2 - 0.02, Math.max(0.02, from.phi + down));
        from.radius = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, from.radius * farther));
        this.camera.position.setFromSpherical(from).add(this.controls.target);
        this.controls.update();
        this.draw();
    }

    /** The picture as it is now, as an image (a PNG as a data URL) with its size on the page; null when it has no size. */
    picture(): { url: string; width: number; height: number } | null {
        const canvas = this.renderer.domElement;
        if (canvas.clientWidth === 0 || canvas.clientHeight === 0) {
            return null;
        }
        // A 3D drawing can only be read in the moment it is drawn.
        this.renderer.render(this.scene, this.camera);
        return { url: canvas.toDataURL("image/png"), width: canvas.clientWidth, height: canvas.clientHeight };
    }

    /** Draws a soft object as it is now: its surface lies `radius` outside its points. */
    private showSoft(name: string, points: ArrayLike<number>, skin: { triangles: readonly number[]; radius: number }): void {
        let soft = this.soft;
        if (!soft || soft.name !== name || soft.out.length !== points.length) {
            this.dropSoft();
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points), 3));
            geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(skin.triangles), 1));
            // Which way is out is told once, from the shape at the start.
            geometry.computeVertexNormals();
            const out = new Float32Array(geometry.getAttribute("normal").array as Float32Array);
            const material = new THREE.MeshStandardMaterial({ color: SOFT_COLOURS[name] ?? SOFT_COLOURS.sponge, roughness: 0.85, side: THREE.DoubleSide });
            const mesh = new THREE.Mesh(geometry, material);
            // Its points move, so the box three.js keeps around it would be wrong.
            mesh.frustumCulled = false;
            this.scene.add(mesh);
            soft = this.soft = { name, mesh, out, sides: new Float32Array(skin.triangles.length / 3).map((_, t) => longestSide(points, skin.triangles, 3 * t)) };
        }
        // The surface without what is torn loose (a crushed strawberry): the triangles that are left, first.
        const index = soft.mesh.geometry.getIndex()!;
        const kept = index.array as Uint32Array;
        let count = 0;
        for (let t = 0; t < soft.sides.length; t++) {
            if (longestSide(points, skin.triangles, 3 * t) <= TORN * soft.sides[t]) {
                kept[count++] = skin.triangles[3 * t];
                kept[count++] = skin.triangles[3 * t + 1];
                kept[count++] = skin.triangles[3 * t + 2];
            }
        }
        index.needsUpdate = true;
        soft.mesh.geometry.setDrawRange(0, count);
        const attribute = soft.mesh.geometry.getAttribute("position");
        const to = attribute.array as Float32Array;
        for (let k = 0; k < points.length; k++) {
            to[k] = points[k] + skin.radius * soft.out[k];
        }
        attribute.needsUpdate = true;
        soft.mesh.geometry.computeVertexNormals();
    }

    private dropSoft(): void {
        if (this.soft) {
            this.scene.remove(this.soft.mesh);
            this.soft.mesh.geometry.dispose();
            (this.soft.mesh.material as THREE.Material).dispose();
            this.soft = null;
        }
    }

    /**
     * Bends a flexible finger in the picture: each of its points moves with the piece it is in,
     * and near a place where the finger bends partly with the piece before and partly with the next.
     */
    private bend(finger: BentFinger, bend: number[]): void {
        const now = bend.map((angle) => angle.toFixed(4)).join(" ");
        if (now === finger.bend) {
            return;
        }
        finger.bend = now;
        const pieces = [[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], ...flexiblePieces(bend)];
        const { rest } = finger;
        const attribute = finger.geometry.getAttribute("position");
        const to = attribute.array as Float32Array;
        for (let k = 0; k < rest.length; k += 3) {
            const x = rest[k], y = rest[k + 1];
            // The piece the point is in (0: the block with the gear), and how far it is on its way to the next.
            let piece = 0, share = 0;
            for (let hinge = 0; hinge < FLEXIBLE_HINGES.length; hinge++) {
                const past = (y - FLEXIBLE_HINGES[hinge] + BEND_ZONE) / (2 * BEND_ZONE);
                if (past >= 1) {
                    piece = hinge + 1;
                } else if (past > 0) {
                    share = past * past * (3 - 2 * past);
                }
            }
            const a = pieces[piece];
            let px = a[0] * x + a[4] * y + a[12], py = a[1] * x + a[5] * y + a[13];
            if (share > 0) {
                const b = pieces[piece + 1];
                px += share * (b[0] * x + b[4] * y + b[12] - px);
                py += share * (b[1] * x + b[5] * y + b[13] - py);
            }
            to[k] = px;
            to[k + 1] = py;
        }
        attribute.needsUpdate = true;
    }

    destroy(): void {
        cancelAnimationFrame(this.frame);
        this.observer.disconnect();
        this.controls.dispose();
        for (const { geometry } of this.bent.values()) {
            geometry.dispose();
        }
        this.object.geometry.dispose();
        this.dropSoft();
        for (const parts of this.geometries.values()) {
            for (const { geometry, material } of parts) {
                geometry.dispose();
                material.dispose();
            }
        }
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }

    private resize(): void {
        const width = this.container.clientWidth, height = this.container.clientHeight;
        if (width === 0 || height === 0) {
            return;
        }
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.draw();
    }

    /** Draws at the next frame; asked several times before that, it draws once. */
    private draw(): void {
        cancelAnimationFrame(this.frame);
        this.frame = requestAnimationFrame(() => this.renderer.render(this.scene, this.camera));
    }
}
