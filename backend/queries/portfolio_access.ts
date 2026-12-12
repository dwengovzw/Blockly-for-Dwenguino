// Who may open a portfolio (REFACTORING_PLAN.md A10.3). One place for the rule, used by the
// portfolio routes and by opening a saved program that sits in a portfolio.
//
// A user may open a portfolio when:
//   - it is one of their own portfolios (users.portfolios),
//   - it is shared with them (portfolios.sharedWith),
//   - it belongs to a student team they are in, or
//   - it belongs to a student team of an assignment in a class group they own.

import type { Types } from "mongoose";
import { Portfolio } from "../models/portfolio.model.js";
import { PortfolioItem } from "../models/portfolio_items/portfolio_item.model.js";
import { StudentTeam } from "../models/student_team.model.js";
import { AssignmentGroup } from "../models/assignment_group.model.js";
import { ClassGroup } from "../models/class_group.model.js";

type Id = Types.ObjectId;

interface UserLike {
    _id: Id,
    portfolios?: unknown[],
}

const sameId = (a: unknown, b: unknown) => String(a) === String(b);

/** True when the user may open (and edit the items of) the portfolio with this _id. */
export async function canAccessPortfolio(user: UserLike, portfolioId: Id): Promise<boolean> {
    if ((user.portfolios ?? []).some((id) => sameId(id, portfolioId))) {
        return true;
    }
    if (await Portfolio.exists({ _id: portfolioId, sharedWith: user._id })) {
        return true;
    }
    const teams = await StudentTeam.find({ portfolio: portfolioId }, { students: 1 }).lean();
    if (teams.some((team) => (team.students ?? []).some((id) => sameId(id, user._id)))) {
        return true;
    }
    if (teams.length === 0) {
        return false;
    }
    const assignments = await AssignmentGroup.find(
        { studentTeams: { $in: teams.map((team) => team._id) } }, { inClassGroup: 1 }).lean();
    const classGroupIds = assignments.map((assignment) => assignment.inClassGroup).filter(Boolean);
    return Boolean(classGroupIds.length > 0
        && await ClassGroup.exists({ _id: { $in: classGroupIds }, ownedBy: user._id }));
}

/** All items of a portfolio, children of children included. */
export async function itemIdsInPortfolio(portfolioId: Id): Promise<Id[]> {
    const portfolio = await Portfolio.findById(portfolioId, { items: 1 }).lean();
    const seen = new Map<string, Id>();
    let next = ((portfolio?.items ?? []) as Id[]);
    while (next.length > 0) {
        next = next.filter((id) => !seen.has(String(id)));
        next.forEach((id) => seen.set(String(id), id));
        if (next.length === 0) break;
        const items = await PortfolioItem.find({ _id: { $in: next } }, { children: 1 }).lean();
        next = items.flatMap((item) => (item.children ?? []) as Id[]);
    }
    return [...seen.values()];
}
