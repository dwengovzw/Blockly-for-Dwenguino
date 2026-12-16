import { fixBlocks, joinFixedParts, validFixedParts } from "../../shared/types/fixed_parts.js"

/** The fields of a saved program that make up its content. */
interface ProjectContent {
    name: string,
    blocklyXml: string,
    cppCode: { filename: string, cppCode: string }[],
    socialRobotXml: string,
    view: string,
    scenario: string,
    board?: string,
    scenarioSettings?: unknown,
    scenarioDocuments?: unknown,
    fixed?: unknown,
    starter?: unknown,
}

/** The content of a saved program as it is, without its id, owner or share link. */
export function contentOfProject(savedState: ProjectContent) {
    return {
        name: savedState.name,
        blocklyXml: savedState.blocklyXml,
        cppCode: savedState.cppCode.map((file) => ({filename: file.filename, cppCode: file.cppCode})),
        socialRobotXml: savedState.socialRobotXml,
        view: savedState.view,
        scenario: savedState.scenario,
        board: savedState.board,
        scenarioSettings: savedState.scenarioSettings ?? {},
        scenarioDocuments: savedState.scenarioDocuments ?? {},
        ...(validFixedParts(savedState.fixed) ? {fixed: validFixedParts(savedState.fixed)} : {}),
    }
}

/**
 * The copy someone else starts from (a share link, A15.5; an assignment, A15.10): the content
 * with what its owner fixed for the copies (A15.6) joined to what was fixed in the program itself.
 */
export function starterCopyOfProject(savedState: ProjectContent) {
    const fixed = joinFixedParts(validFixedParts(savedState.fixed), validFixedParts(savedState.starter))
    const { fixed: _own, ...content } = contentOfProject(savedState)
    return {
        ...content,
        blocklyXml: fixed?.parts.includes("blocks") ? fixBlocks(savedState.blocklyXml) : savedState.blocklyXml,
        ...(fixed ? {fixed} : {}),
    }
}
