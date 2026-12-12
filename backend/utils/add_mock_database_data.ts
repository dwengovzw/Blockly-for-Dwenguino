// Test users and demo data for development (REFACTORING_PLAN.md A10.4). They log in with the test
// logins (TEST_LOGINS=true), never in production.
//
// Safe to run again: test users are only created when they are missing, and existing users are
// never changed, so a tester's profile or accepted terms stay. The demo data (portfolios, class
// groups, assignments) is only created together with the users, on a database that had none of
// them: on any other database it would end up with no one, or twice.
//
// Runs at start-up with SEED_MOCK_DATA=true, or on its own with `npm run seed` (backend/seed.ts).

import { User, IUser, IUserDoc } from "../models/user.model.js"
import { StudentTeam, IStudentTeam } from "../models/student_team.model.js"
import { AssignmentGroup, IAssignmentGroup } from "../models/assignment_group.model.js"
import { ClassGroup, IClassGroup } from "../models/class_group.model.js"
import { Portfolio, INewPortfolio } from "../models/portfolio.model.js"
import { TextItem, ITextItem } from "../models/portfolio_items/text_item.model.js"
import db from "../config/db.config.js"
import { makeSharingCode } from "./utils.js"
import { BlocklyProgSequenceItem } from "../models/portfolio_items/blockly_programming_sequence.model.js"
import LogItem from "../models/logitem.model.js"
import { SocialRobotDesignItem } from "../models/portfolio_items/social_robot_design_item.model.js"

const TEST_PLATFORM = "test"
const { user, student, teacher, admin } = db.ROLES

type TestUser = Pick<IUser, "userId" | "firstname" | "lastname" | "email" | "birthdate"> & { roles: string[] }

/** The accounts behind "Login as admin / teacher / student" (login.ts) and the other demo users. */
export const TEST_USERS: TestUser[] = [
    { userId: "admin", firstname: "Tom", lastname: "Neutens", email: "tom@dwengo.org", birthdate: new Date(1990, 6, 20), roles: [user, teacher, student, admin] },
    { userId: "teacher1", firstname: "Natacha", email: "natacha@dwengo.org", roles: [user, teacher] },
    { userId: "teacher2", firstname: "Bjarne", email: "bjarne@dwengo.org", roles: [user, teacher] },
    { userId: "student1", firstname: "Raf", roles: [user, student] },
    { userId: "student2", firstname: "Jana", roles: [user, student] },
    { userId: "student3", firstname: "Mat", roles: [user, student] },
    { userId: "student4", firstname: "Lisa", roles: [user, student] },
    { userId: "student5", firstname: "Carine", roles: [user, student] },
]

export interface SeedResult {
    /** Test users that did not exist yet. */
    createdUsers: number
    /** Whether the demo data was created (only on a database without test users). */
    demoData: boolean
}

/** Creates the missing test users, and the demo data when all of them were missing. */
export async function mockDatabaseData(): Promise<SeedResult> {
    if (!(Object.values(db.PLATFORMS) as string[]).includes(TEST_PLATFORM)) {
        throw new Error("The test users need the test platform: set TEST_LOGINS=true.")
    }
    const users: Record<string, IUserDoc> = {}
    let createdUsers = 0
    for (const { roles, ...profile } of TEST_USERS) {
        let found = await User.findOne({ platform: TEST_PLATFORM, userId: profile.userId })
        if (!found) {
            found = await new User({ ...profile, platform: TEST_PLATFORM, portfolios: [], roles: roles.map((name) => ({ name })) }).save()
            createdUsers++
        }
        users[profile.userId] = found as IUserDoc
    }
    const demoData = createdUsers === TEST_USERS.length
    if (demoData) {
        await createDemoData(users)
    }
    return { createdUsers, demoData }
}

/** Portfolios with items, two class groups with a student team and assignments. */
async function createDemoData(users: Record<string, IUserDoc>) {
    const textItem = (data: ITextItem) => new TextItem(data).save()
    const position = (x: number, y: number) => ({ x, y })

    const textItem1 = await textItem({ name: "Text item 1", mdText: "#Title \n This is a text based portfolio item.", children: [], displayInformation: position(100, 50), needsTeacherAttention: false, needsStudentAttention: false })
    const textItem2 = await textItem({
        name: "Text item",
        mdText: MARKDOWN_EXAMPLE,
        children: [], displayInformation: position(400, 100), needsTeacherAttention: true, needsStudentAttention: false,
    })
    const textItem4 = await textItem({ name: "Text item 4", mdText: "#Title \n This is a text based portfolio item.", children: [], displayInformation: position(600, 400), needsTeacherAttention: true, needsStudentAttention: false })

    const logItem = await new LogItem({ timestamp: new Date(), eventName: "workspaceChange", data: WORKSPACE_XML }).save()
    const sequenceItem = await new BlocklyProgSequenceItem({ name: "BlocklyProgSequenceItem", eventSequence: [logItem], children: [textItem4._id] }).save()
    const robotItem = await new SocialRobotDesignItem({ name: "SocialRobotDesignItem", socialRobotDesignXml: SOCIAL_ROBOT_XML, children: [], displayInformation: position(100, 250) }).save()
    const textItem3 = await textItem({ name: "Text item 3", mdText: "#Title \n This is a text based portfolio item.", children: [sequenceItem._id, robotItem._id], displayInformation: position(80, 150), needsTeacherAttention: true, needsStudentAttention: false })

    const portfolio = (data: Omit<INewPortfolio, "created" | "lastEdited" | "isPublic">) =>
        new Portfolio({ created: new Date(), lastEdited: new Date(), isPublic: false, ...data }).save()

    const adminPortfolio = await portfolio({ name: "A portfolio owned by the admin, not shared with anyone.", items: [textItem2._id] })
    const studentPortfolio = await portfolio({
        name: "Raf his portfolio shared with admin",
        items: [textItem2._id, textItem3._id, textItem4._id, sequenceItem._id, robotItem._id],
        sharedWith: [users.admin._id],
    })
    const teamPortfolio = await portfolio({ name: "A portfolio owned by student team 1, in classgroup 1, owned by admin and teacher 1.", items: [textItem1._id] })
    await User.updateOne({ _id: users.admin._id }, { $push: { portfolios: adminPortfolio._id } })
    await User.updateOne({ _id: users.student1._id }, { $push: { portfolios: studentPortfolio._id } })

    const classGroup1: IClassGroup = {
        name: "classgroup 1",
        description: "This is the first classgroup",
        createdAt: new Date(),
        sharingCode: makeSharingCode(),
        awaitingStudents: [users.student1._id, users.student2._id],
        students: [users.student3._id, users.student4._id, users.student5._id],
        ownedBy: [users.admin._id, users.teacher1._id],
    }
    const savedClassGroup1 = await new ClassGroup(classGroup1).save()
    const team: IStudentTeam = { portfolio: teamPortfolio._id, students: [users.student3._id, users.student4._id] }
    const savedTeam = await new StudentTeam(team).save()
    const assignment1: IAssignmentGroup = {
        inClassGroup: savedClassGroup1._id,
        name: `Assignment group for class ${savedClassGroup1.name}`,
        description: `Assignment group for class ${savedClassGroup1.name} with teams: ${savedTeam.uuid}`,
        studentTeams: [savedTeam._id],
    }
    await new AssignmentGroup(assignment1).save()

    const classGroup2: IClassGroup = {
        name: "classgroup 2",
        description: "This is the second classgroup",
        createdAt: new Date(),
        sharingCode: makeSharingCode(),
        awaitingStudents: [],
        students: [users.student1._id],
        ownedBy: [users.teacher2._id],
    }
    const savedClassGroup2 = await new ClassGroup(classGroup2).save()
    const assignment2: IAssignmentGroup = {
        inClassGroup: savedClassGroup2._id,
        name: `Assignment group for class ${savedClassGroup2.name}`,
        description: `Assignment group for class ${savedClassGroup2.name} without teams`,
        studentTeams: [],
    }
    await new AssignmentGroup(assignment2).save()
}

const MARKDOWN_EXAMPLE = `# My Random Markdown Text

## Headers

This is a paragraph with a level 2 header above it. Here's a level 3 header:

### This is a level 3 header

## Emphasis

You can make text *italic* or **bold**. You can even combine **_both_**!

## Lists

Here's an unordered list:
- Item 1
- Item 2
- Item 3

And an ordered list:
1. First item
2. Second item
3. Third item

## Links and Images

Here's a [link to Google](https://www.google.com).

Here's an image:
![A cute cat](https://placekitten.com/200/300)

## Code

You can write code inline with backticks: \`print("Hello, world!")\`.



Or you can write a code block:

## Blockquotes

> This is a blockquote. You can quote someone famous or just make something up.

## Horizontal Rule

---

That's all for now! Enjoy using Markdown.

`

const WORKSPACE_XML = '<xml xmlns="https://developers.google.com/blockly/xml"><block type="setup_loop_structure" id="b1?[.uk?~eC%MS;c0sEx" x="95" y="100"><statement name="LOOP"><block type="dwenguino_lcd" id="2pHC=Dwk+bfYac}yUFVN"><value name="text"><block type="text" id="t`w,[RH_ys{jCON,hx|g"><field name="TEXT">Hello portfolio</field></block></value><value name="line_number"><block type="char_type" id="q_Aq_jLq$-RV[N*eg@[."><field name="BITMASK">0</field></block></value><value name="character_number"><block type="char_type" id="ez:fm^NAA2*8Q3S=Oqvj"><field name="BITMASK">0</field></block></value></block></statement></block></xml>'

const SOCIAL_ROBOT_XML = `<xml xmlns="http://www.w3.org/1999/xhtml"><Item  Type='background' Class='background1' Id='1'></Item><Item  Type='lcd' Id='1' OffsetLeft='391' OffsetTop='107' Classes='undefined'></Item><Item  Type='servo' Name='servo' Id='1' Width='86' Height='149' OffsetLeft='170' OffsetTop='252' Pins='{"digitalPin":"SERVO_3"}' State='[object Object]' CanvasId='sim_servo_canvas1' Classes='servo_canvas hand_canvas' Angle='0' PrevAngle='0' Costume='righthand' X='0' Y='30'></Item><Item  Type='servo' Name='servo' Id='2' Width='86' Height='149' OffsetLeft='629' OffsetTop='215' Pins='{"digitalPin":"SERVO_4"}' State='[object Object]' CanvasId='sim_servo_canvas2' Classes='servo_canvas hand_canvas' Angle='0' PrevAngle='0' Costume='lefthand' X='0' Y='30'></Item></xml>`
