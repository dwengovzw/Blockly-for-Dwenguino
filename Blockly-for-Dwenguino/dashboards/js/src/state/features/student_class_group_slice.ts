import { msg } from "@lit/localize"
import { createSlice } from "@reduxjs/toolkit"
import { setNotificationMessage, NotificationMessageType, loading, doneLoading } from "./notification_slice"
import { fetchAuth, createRequestMiddleware } from "../../middleware/fetch"
import type { AssignmentForPupil } from "../../../../../../shared/types/assignment"

interface StudentClassGroupInfo {
    uuid : string,
    name: string,
    description: string
}


const initialGroups: StudentClassGroupInfo[] = []
const initialPending: StudentClassGroupInfo[] = []

/** An assignment of one of the pupil's classes, with the pupil's own state in it (A15.10). */
interface StudentAssignmentInfo extends AssignmentForPupil {
    classGroup: string,
    /** The uuid of the pupil's project for it; null until it is started. */
    project: string | null
}
const initialAssignments: StudentAssignmentInfo[] = []

const initialStudentClassGroups = {
    groups: initialGroups,
    pending: initialPending,
    assignments: initialAssignments
}

export const studentClassGroupSlice = createSlice({
    name: "studentClassGroup",
    initialState: initialStudentClassGroups,
    reducers: {
        setGroups: (state, action) => {
            state.groups = action.payload
        },
        setPending: (state, action) => {
            state.pending = action.payload
        },
        setAssignments: (state, action) => {
            state.assignments = action.payload
        },
        feedbackRead: (state, action) => {
            const assignment = state.assignments.find((a) => a.uuid === action.payload)
            if (assignment?.feedback) {
                assignment.feedback.read = true
            }
        },
        removeGroup: (state, action) => {
            state.groups = state.groups.filter((info: StudentClassGroupInfo) => {return info.uuid != action.payload.uuid})
        },
        removePending: (state, action) => {
            state.pending = state.pending.filter((info: StudentClassGroupInfo) => {return info.uuid != action.payload.uuid})
        }
    }
})

const getAllStudentClassGroups = () => {
    return createRequestMiddleware(`${globalSettings.hostname}/classgroup/mine`, "GET", (dispatch: any, getState: any, json: any) => {
        let groups: StudentClassGroupInfo[] = json.classGroups.map((info) => {return {uuid: info.uuid, description: info.description, name: info.name}})
        let pending:  StudentClassGroupInfo[] = json.pendingClassGroups.map((info) => {return {uuid: info.uuid, description: info.description, name: info.name}})
        dispatch(setGroups(groups))
        dispatch(setPending(pending))
        }, null, msg("Error getting classgroup"))
}

const getMyAssignments = () => {
    return createRequestMiddleware(`${globalSettings.hostname}/assignment/mine`, "GET", (dispatch: any, getState: any, json: any) => {
        dispatch(setAssignments(json))
    }, null, msg("Error getting assignments"))
}

/**
 * Opens the pupil's project for an assignment in the IDE; the first time the server makes it
 * from the teacher's starter project.
 */
const openAssignment = (uuid: string, locale: string) => {
    return createRequestMiddleware(`${globalSettings.hostname}/assignment/start/${encodeURIComponent(uuid)}`, "PUT", (dispatch: any, getState: any, json: any) => {
        window.location.href = `${globalSettings.hostname}/savedstates/open?uuid=${encodeURIComponent(json.project)}&lang=${encodeURIComponent(locale)}`
    }, {}, msg("Could not open the assignment"))
}

/** The pupil opened the teacher's note on an assignment (A15.12). */
const readFeedback = (uuid: string) => {
    return async (dispatch: any) => {
        dispatch(feedbackRead(uuid))
        try {
            await fetch(`${globalSettings.hostname}/assignment/feedback/${encodeURIComponent(uuid)}/read`, {
                method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}",
            })
        } catch {
            // The teacher still sees it as unread: it is told the next time the pupil opens it.
        }
    }
}

const leaveClassGroup = (uuid) => {
    return createRequestMiddleware(`${globalSettings.hostname}/classgroup/leave/${uuid}`, "DELETE", (dispatch: any, getState: any, json: any) => {
        dispatch(setNotificationMessage(msg("Left classgroup ") + uuid, NotificationMessageType.MESSAGE, 2500))
        dispatch(getAllStudentClassGroups())
        dispatch(getMyAssignments())
    }, null, msg("Error leaving classgroup"))
}

const joinClassGroup = (sharingCode) => {
    return createRequestMiddleware(`${globalSettings.hostname}/classgroup/join/${sharingCode}`, "PUT", (dispatch: any, getState: any, json: any) => {
        dispatch(setNotificationMessage(msg("Joined classgroup, awaiting approval by teacher"), NotificationMessageType.MESSAGE, 2500))
        dispatch(getAllStudentClassGroups())
    }, null, msg("Error joining classgroup"))
}

const { setGroups, setPending, setAssignments, feedbackRead, removeGroup, removePending } = studentClassGroupSlice.actions

const studentClassGroupReducer = studentClassGroupSlice.reducer

export { studentClassGroupReducer, leaveClassGroup, getAllStudentClassGroups, joinClassGroup, getMyAssignments, openAssignment, readFeedback, StudentClassGroupInfo, StudentAssignmentInfo }