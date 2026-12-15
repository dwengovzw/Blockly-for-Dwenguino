/**
 * The two parts of a scenario with a field (REFACTORING_PLAN.md A12.5): the field above, and
 * under it the pane for the picture of the board. Their place and size are in css/style.css.
 */
export function makeFieldAndBoard(containerId: string): { field: HTMLElement; board: HTMLElement } {
    const field = document.createElement("div");
    field.id = "sim_field_pane";
    field.className = "sim_field_pane";
    const board = document.createElement("div");
    board.id = "sim_board_pane";
    board.className = "sim_board_pane";
    document.getElementById(containerId)!.append(field, board);
    return { field, board };
}
