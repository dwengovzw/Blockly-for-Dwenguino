/**
 * The riding robot, in an open field or between walls (REFACTORING_PLAN.md A12.6). The world is
 * robot_world.ts, in centimetres; this file only draws it, as large as the field's pane allows,
 * and shows the board under it. With walls the robot has a sonar on its front.
 */
import type BoardState from "../../simulation/board_state.ts";
import type { RunState, Scenario, ScenarioSettingsOfOne } from "../scenario.ts";
import type { JsonValue } from "../../../../../../shared/types/scenario_document.ts";
import DwenguinoBoardSimulation from "../dwenguino_board_simulation.js";
import { makeFieldAndBoard } from "../field_and_board.ts";
import { FIELD, ROBOT, START, distanceToWall, step, type Pose } from "./robot_world.ts";

declare const settings: { basepath: string };

const percent = (part: number, whole: number): string => `${Math.round(part / whole * 100000) / 1000}%`;

class RidingRobotScenario implements Scenario {
    readonly name: string;
    private readonly walls: boolean;
    private readonly picture: any;
    private pose: Pose = { ...START };
    private panes: { field: HTMLElement; board: HTMLElement } | null = null;
    private robot: HTMLElement | null = null;

    constructor(logger: unknown, name: string, walls: boolean) {
        this.name = name;
        this.walls = walls;
        this.picture = new DwenguinoBoardSimulation(logger);
        if (walls) {
            // The sonar measures the distance to the wall; the user does not set it.
            this.picture.setUseSonarSlider(false);
        }
    }

    /** Where the robot is, in the world's centimetres and degrees. */
    getPose(): Pose {
        return { ...this.pose };
    }

    init(board: BoardState, containerId: string): void {
        const container = document.getElementById(containerId);
        if (!container) {
            return;
        }
        container.replaceChildren();
        this.panes = makeFieldAndBoard(containerId);

        // The field keeps the shape of the world and is as large as its pane allows (css/style.css).
        const world = document.createElement("div");
        world.className = "sim_robot_world";
        const field = document.createElement("div");
        field.id = "sim_robot_field";
        field.className = this.walls ? "sim_robot_field sim_robot_walls" : "sim_robot_field";
        field.style.aspectRatio = `${FIELD.width} / ${FIELD.height}`;
        this.robot = document.createElement("div");
        this.robot.id = "sim_animation";
        this.robot.className = "sim_robot";
        this.robot.style.width = percent(ROBOT.length, FIELD.width);
        this.robot.style.height = percent(ROBOT.width, FIELD.height);
        this.robot.style.backgroundImage = `url('${settings.basepath}DwenguinoIDE/img/board/robot.png')`;
        field.appendChild(this.robot);
        world.appendChild(field);
        this.panes.field.appendChild(world);

        this.pose = { ...START };
        this.picture.resetScenario();
        this.picture.initSimulationState(board);
        this.picture.initSimulationDisplay(this.panes.board.id);
        this.measure(board);
        this.show();
    }

    update(dt: number, board: BoardState): void {
        this.pose = step(this.pose, { motor1: board.getMotorSpeed(1), motor2: board.getMotorSpeed(2) }, dt, this.walls);
        this.measure(board);
        this.show();
        this.picture.updateScenario(board);
    }

    render(board: BoardState): void {
        this.show();
        this.picture.updateScenarioDisplay(board);
    }

    reset(board: BoardState): void {
        this.pose = { ...START };
        this.picture.resetScenario();
        this.measure(board);
        this.show();
    }

    setRunState(state: RunState): void {
        this.picture.setIsSimulationRunning(state === "running");
        this.picture.setIsSimulationPaused(state === "paused");
    }

    destroy(): void {
        this.picture.destroy();
        this.panes?.field.remove();
        this.panes?.board.remove();
        this.panes = null;
        this.robot = null;
    }

    getSettings(): ScenarioSettingsOfOne {
        return {};
    }

    applySettings(settings: ScenarioSettingsOfOne): void {
    }

    getDocument(): JsonValue | null {
        return null;
    }

    applyDocument(data: JsonValue, version: number): void {
    }

    addStateHasChangedListener(listener: () => void): void {
        // Nothing of this scenario is saved, so nothing changes.
    }

    /** With walls, the sonar of the board reads the distance to the wall the robot looks at. */
    private measure(board: BoardState): void {
        if (this.walls && board) {
            board.setScenarioSonarDistance(distanceToWall(this.pose));
        }
    }

    /** Puts the robot at its place in the field, in shares of the field. */
    private show(): void {
        if (!this.robot) {
            return;
        }
        const { x, y, heading } = this.pose;
        this.robot.style.left = percent(x, FIELD.width);
        this.robot.style.top = percent(y, FIELD.height);
        this.robot.style.transform = `translate(-50%, -50%) rotate(${Math.round(heading * 100) / 100}deg)`;
        // The place in the world, for checks and for tools that read the page.
        this.robot.dataset.x = x.toFixed(2);
        this.robot.dataset.y = y.toFixed(2);
        this.robot.dataset.heading = heading.toFixed(2);
    }
}

export default RidingRobotScenario;
