interface GlobalSettings {
    basepath:string,
    hostname:string,
    savedProgramUUID:string,
    editorState:string,
    loggedIn:boolean,
    /** Set by the dashboard page (backend/views/dashboard.ejs): the switches the backend has on. */
    features?: { classroom: boolean },

}

declare const globalSettings: GlobalSettings;