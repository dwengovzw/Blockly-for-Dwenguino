// A user's own data (REFACTORING_PLAN.md A6, GDPR): export everything that is stored about
// them, or delete their account with it.
//
// What belongs to a user:
//   - the profile (users)
//   - saved programs (savedstates.user)
//   - activity logs (loggings.userId)
//   - their own portfolios with their items (users.portfolios, items in a tree of children)
//   - membership of class groups (owner, student, waiting) and of student teams
// Deleting removes the first four and the memberships. A class group the user owns alone goes
// too, with its assignment groups, student teams and team portfolios: no one could reach them.

import type { Request, Response } from "express";
import type { Types } from "mongoose";
import { User } from "../models/user.model.js";
import { SavedState } from "../models/saved_state.model.js";
import LogItem from "../models/logitem.model.js";
import { Portfolio } from "../models/portfolio.model.js";
import { PortfolioItem } from "../models/portfolio_items/portfolio_item.model.js";
import { ClassGroup } from "../models/class_group.model.js";
import { AssignmentGroup } from "../models/assignment_group.model.js";
import { StudentTeam } from "../models/student_team.model.js";
import { HandIn } from "../models/hand_in.model.js";
import { ProjectVersion } from "../models/project_version.model.js";
import { logger } from "../utils/logger.js";

type Id = Types.ObjectId;

/** All portfolio items in these portfolios, children included. */
async function itemIdsOfPortfolios(portfolioIds: Id[]): Promise<Id[]> {
    const portfolios = await Portfolio.find({ _id: { $in: portfolioIds } }, { items: 1 }).lean();
    let next: Id[] = portfolios.flatMap((portfolio) => (portfolio.items ?? []) as Id[]);
    const seen = new Map<string, Id>();
    while (next.length > 0) {
        next = next.filter((id) => !seen.has(String(id)));
        next.forEach((id) => seen.set(String(id), id));
        if (next.length === 0) break;
        const items = await PortfolioItem.find({ _id: { $in: next } }, { children: 1 }).lean();
        next = items.flatMap((item) => (item.children ?? []) as Id[]);
    }
    return [...seen.values()];
}

/** Removes portfolios and their items. */
async function deletePortfolios(portfolioIds: Id[]) {
    if (portfolioIds.length === 0) return;
    const itemIds = await itemIdsOfPortfolios(portfolioIds);
    await PortfolioItem.deleteMany({ _id: { $in: itemIds } });
    await Portfolio.deleteMany({ _id: { $in: portfolioIds } });
}

/** Leaves out Mongoose's version key; ObjectIds become strings through their toJSON. */
function jsonReplacer(key: string, value: unknown) {
    return key === "__v" ? undefined : value;
}

class AccountController {
    /**
     * GET /user/export: everything stored about the user, as a JSON download. Logs can be many,
     * so they are streamed.
     */
    static async exportData(req: Request, res: Response) {
        const user = req.user;
        const portfolioIds = (user.portfolios ?? []) as Id[]; // requireUser does not populate them
        try {
            const savedPrograms = await SavedState.find({ user: user._id }, { user: 0 }).lean();
            const portfolios = await Portfolio.find({ _id: { $in: portfolioIds } }).lean();
            const portfolioItems = await PortfolioItem.find({ _id: { $in: await itemIdsOfPortfolios(portfolioIds) } }).lean();
            const classGroups = await ClassGroup.find(
                { $or: [{ ownedBy: user._id }, { students: user._id }, { awaitingStudents: user._id }] },
                { name: 1, uuid: 1, ownedBy: 1, students: 1, awaitingStudents: 1 }).lean();
            const studentTeams = await StudentTeam.find({ students: user._id }, { uuid: 1, portfolio: 1 }).lean();
            const handIns = await HandIn.find({ student: user._id }, { student: 0, _id: 0, project: 0, assignment: 0 }).lean();
            const programVersions = await ProjectVersion.find({ user: user._id }, { user: 0, _id: 0 }).lean();

            const profile = {
                uuid: user.uuid,
                platform: user.platform,
                userId: user.userId,
                firstname: user.firstname,
                lastname: user.lastname,
                email: user.email,
                birthdate: user.birthdate,
                schoolId: user.schoolId,
                grade: user.grade,
                acceptedTerms: user.acceptedTerms,
                roles: (user.roles ?? []).map((role) => role.name),
            };
            const memberships = classGroups.map((group) => ({
                uuid: group.uuid,
                name: group.name,
                as: (group.ownedBy ?? []).some((id) => user._id.equals(id as Id)) ? "teacher"
                    : (group.students ?? []).some((id) => user._id.equals(id as Id)) ? "student" : "waiting for approval",
            }));

            res.status(200);
            res.attachment("dwengo-data.json");
            res.type("application/json");
            const head = {
                exportedAt: new Date(),
                profile,
                savedPrograms,
                portfolios,
                portfolioItems,
                classGroups: memberships,
                studentTeams,
                handIns,
                programVersions,
            };
            // Everything but the logs, then the logs one by one.
            const headJson = JSON.stringify(head, jsonReplacer, 1);
            res.write(headJson.slice(0, -2) + ',\n "logs": [');
            let first = true;
            for await (const log of LogItem.find({ userId: user._id }, { userId: 0 }).sort({ timestamp: 1 }).lean().cursor()) {
                res.write((first ? "\n  " : ",\n  ") + JSON.stringify(log, jsonReplacer));
                first = false;
            }
            res.end("\n ]\n}\n");
        } catch (error) {
            logger.error("Exporting a user's data failed", error);
            if (!res.headersSent) {
                res.status(500).send({ message: "Unable to export your data" });
            } else {
                res.destroy(); // a cut-off download, rather than one that looks complete
            }
        }
    }

    /**
     * DELETE /user/account: deletes the account and the user's data. The body must say
     * {"confirm": "DELETE"}, so no request deletes an account by accident. Every step can run
     * again: if one fails, the user can retry.
     */
    static async deleteAccount(req: Request, res: Response) {
        if (req.body?.confirm !== "DELETE") {
            return res.status(400).send({ message: 'Confirm with {"confirm": "DELETE"}.' });
        }
        const user = req.user;
        const id: Id = user._id;
        try {
            await AccountController.deleteUserData(id, (user.portfolios ?? []) as Id[]);
            req.session = null;
            return res.status(200).send({ message: "Your account has been deleted." });
        } catch (error) {
            logger.error("Deleting an account failed", error);
            return res.status(500).send({ message: "Unable to delete your account. Try again later." });
        }
    }

    static async deleteUserData(id: Id, ownPortfolios: Id[]) {
        await SavedState.deleteMany({ user: id });
        await ProjectVersion.deleteMany({ user: id }); // the earlier versions of those programs (A15.15)
        await HandIn.deleteMany({ student: id }); // what the user handed in for assignments (A15.10)
        await LogItem.deleteMany({ userId: id });
        await deletePortfolios(ownPortfolios);
        await Portfolio.updateMany({ sharedWith: id }, { $pull: { sharedWith: id } });

        // Class groups the user owns alone: with their assignment groups, teams and team portfolios.
        const ownedAlone = await ClassGroup.find({ ownedBy: { $eq: [id] } }, { _id: 1 }).lean();
        const groupIds = ownedAlone.map((group) => group._id);
        if (groupIds.length > 0) {
            const assignmentGroups = await AssignmentGroup.find({ inClassGroup: { $in: groupIds } }, { studentTeams: 1 }).lean();
            const teamIds = assignmentGroups.flatMap((group) => (group.studentTeams ?? []) as Id[]);
            const teams = await StudentTeam.find({ _id: { $in: teamIds } }, { portfolio: 1 }).lean();
            await deletePortfolios(teams.map((team) => team.portfolio as Id).filter(Boolean));
            await StudentTeam.deleteMany({ _id: { $in: teamIds } });
            await HandIn.deleteMany({ assignment: { $in: assignmentGroups.map((group) => group._id) } });
            await AssignmentGroup.deleteMany({ inClassGroup: { $in: groupIds } });
            await ClassGroup.deleteMany({ _id: { $in: groupIds } });
        }
        await ClassGroup.updateMany(
            { $or: [{ ownedBy: id }, { students: id }, { awaitingStudents: id }] },
            { $pull: { ownedBy: id, students: id, awaitingStudents: id } });
        await StudentTeam.updateMany({ students: id }, { $pull: { students: id } });
        // Assignments the user (a teacher) made stay with the pupils, without an owner.
        await PortfolioItem.updateMany({ ownedBy: id }, { $unset: { ownedBy: 1 } }, { strict: false });

        await User.deleteOne({ _id: id });
    }
}

export default AccountController;
