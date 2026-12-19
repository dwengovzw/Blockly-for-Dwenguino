/**
 * The picture of a kit gripper in 3D (REFACTORING_PLAN.md A17.2). It only draws: where the parts
 * are comes from gripper_kit.ts. It draws when something changed, not all the time.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gripperPose, type GripperConfig } from "./gripper_kit.ts";
import type { KitMesh } from "./kit_model.ts";

/** The colours of the printed kit, as its building instructions show them. */
const COLOURS: Record<string, number> = {
    green: 0x3fa34d, purple: 0x6a4fe0, pink: 0xf0607f, orange: 0xf7931e, maroon: 0x9d2235, tpu: 0x2a2a2a, metal: 0x9aa3ab, servo: 0x1f4fe0, pcb: 0x7fc4a0,
};

/** How high the plate hangs above the table in the picture (metres), until the arm carries it (A17.4). */
const PLATE_HEIGHT = 0.19;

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
        container.appendChild(canvas);

        this.scene.background = new THREE.Color(0xf7f7f7);
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(0.3, 0.6, 0.4);
        this.scene.add(sun);
        const table = new THREE.GridHelper(0.4, 8, 0xbdbdbd, 0xdcdcdc);
        this.scene.add(table);
        this.gripper.position.y = PLATE_HEIGHT;
        this.scene.add(this.gripper);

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

        this.camera.position.set(0.24, 0.2, 0.3);
        this.controls = new OrbitControls(this.camera, canvas);
        this.controls.target.set(0, 0.11, 0);
        this.controls.minDistance = 0.1;
        this.controls.maxDistance = 1.2;
        this.controls.update();
        this.controls.addEventListener("change", () => this.draw());
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(container);
        this.resize();
    }

    /** Shows this gripper with its servos at these angles. */
    show(config: GripperConfig, servoAngles: number[]): void {
        const placed = gripperPose(config, servoAngles);
        const wanted = new Set(placed.map((part) => `${part.finger}/${part.group}`));
        for (const [key, object] of this.shown) {
            if (!wanted.has(key)) {
                this.gripper.remove(object);
                this.shown.delete(key);
            }
        }
        for (const part of placed) {
            const key = `${part.finger}/${part.group}`;
            let object = this.shown.get(key);
            if (!object) {
                object = new THREE.Group();
                object.matrixAutoUpdate = false;
                for (const { geometry, material } of this.geometries.get(part.group) ?? []) {
                    object.add(new THREE.Mesh(geometry, material));
                }
                this.gripper.add(object);
                this.shown.set(key, object);
            }
            object.matrix.fromArray(part.matrix);
        }
        this.draw();
    }

    destroy(): void {
        cancelAnimationFrame(this.frame);
        this.observer.disconnect();
        this.controls.dispose();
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
