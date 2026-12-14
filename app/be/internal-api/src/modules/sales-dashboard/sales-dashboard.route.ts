import { Router } from "express";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { Account, Quotation, SalesAccountAssignment, SecurityAccessLog, SecurityAccessLogArchive } from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { studentPicClient } from "../../integrations/student-api/student-api.client";

export const salesDashboardRouter = Router();

const HOUR = 60 * 60 * 1000;
const TOKYO_OFFSET = 9 * HOUR;
function monthRange(year: number, monthIndex: number) {
  return {
    start: new Date(Date.UTC(year, monthIndex, 1) - TOKYO_OFFSET),
    end: new Date(Date.UTC(year, monthIndex + 1, 1) - TOKYO_OFFSET),
  };
}

function currentJakartaMonth(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    monthIndex: Number(parts.find((part) => part.type === "month")?.value) - 1,
  };
}

salesDashboardRouter.get(
  "/",
  authorizeActiveRole(ROLES.SALES),
  authorizedBusinessHandler({ roles: [ROLES.SALES] }, async (auth, req, res) => {
    const rawYear = req.query.year;
    const year = rawYear === undefined ? currentJakartaMonth(new Date()).year : Number(rawYear);
    if (!Number.isInteger(year) || year < 2000 || year > 2100 || (rawYear !== undefined && String(year) !== rawYear)) {
      return res.status(400).json({ message: "Invalid year" });
    }

    const [assignments, allPics] = await Promise.all([
      SalesAccountAssignment.findAll({
        where: { sales_subject: auth.userId, ended_at: null },
        attributes: ["account_id"],
        raw: true,
      }),
      studentPicClient.list(auth),
    ]);
    const assignedAccountIds = [...new Set(assignments.map((assignment) => assignment.account_id))];
    const accounts = assignedAccountIds.length
      ? await Account.findAll({
          where: { id: { [Op.in]: assignedAccountIds }, status: "ACTIVE" },
          attributes: ["id"],
          raw: true,
        })
      : [];
    const managedAccountIds = new Set(accounts.map((account) => account.id));

    const activeAssignmentIds = (pic: (typeof allPics.items)[number]) =>
      pic.assignments.filter((assignment) => !assignment.ended_at).map((assignment) => assignment.account_id);
    const currentPics = allPics.items.filter((pic) => pic.status !== "INACTIVE");
    const assignedPics = currentPics.filter((pic) => activeAssignmentIds(pic).length > 0);
    const unassignedPics = currentPics.filter((pic) => activeAssignmentIds(pic).length === 0);
    const managedPics = currentPics.filter((pic) => activeAssignmentIds(pic).some((id) => managedAccountIds.has(id)));

    const now = new Date();
    const { year: currentYear, monthIndex: currentMonthIndex } = currentJakartaMonth(now);
    const currentRange = monthRange(currentYear, currentMonthIndex);
    const previousRange = monthRange(currentMonthIndex === 0 ? currentYear - 1 : currentYear, (currentMonthIndex + 11) % 12);
    const yearStart = monthRange(year, 0).start;
    const yearEnd = monthRange(year, 11).end;
    const quoteBaseWhere = { created_by_subject: auth.userId, deleted_at: null };
    const [quotationMade, previousMonthQuotation, yearlyQuotations] = await Promise.all([
      Quotation.count({ where: { ...quoteBaseWhere, created_at: { [Op.gte]: currentRange.start, [Op.lt]: currentRange.end } } }),
      Quotation.count({ where: { ...quoteBaseWhere, created_at: { [Op.gte]: previousRange.start, [Op.lt]: previousRange.end } } }),
      Quotation.findAll({
        where: { ...quoteBaseWhere, created_at: { [Op.gte]: yearStart, [Op.lt]: yearEnd } },
        attributes: ["created_at"],
        raw: true,
      }),
    ]);
    const monthlyQuotations = Array.from({ length: 12 }, () => 0);
    for (const quotation of yearlyQuotations) {
      const date = new Date(quotation.created_at);
      const jakartaYear = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", year: "numeric" }).format(date));
      if (jakartaYear !== year) continue;
      const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", month: "numeric" }).format(date)) - 1;
      if (month >= 0 && month < 12) monthlyQuotations[month] += 1;
    }

    const managedPicSubjects = managedPics.map((pic) => pic.keycloak_subject).filter(Boolean);
    const successfulLogins = managedPicSubjects.length
      ? await Promise.all([
          SecurityAccessLog.findAll({
            where: {
              actor_subject: { [Op.in]: managedPicSubjects },
              event_type: "LOGIN",
              outcome: "SUCCESS",
            },
            attributes: ["actor_subject"],
            group: ["actor_subject"],
            raw: true,
          }),
          SecurityAccessLogArchive.findAll({
            where: {
              actor_subject: { [Op.in]: managedPicSubjects },
              event_type: "LOGIN",
              outcome: "SUCCESS",
            },
            attributes: ["actor_subject"],
            group: ["actor_subject"],
            raw: true,
          }),
        ])
      : [[], []];
    const loggedInSubjects = new Set(successfulLogins.flatMap((rows) => rows.map((login) => login.actor_subject)));
    const needsAction = managedPics
      .filter((pic) => !loggedInSubjects.has(pic.keycloak_subject))
      .map((pic) => ({ id: pic.id, name: pic.name, email: pic.email }))
      .slice(0, 10);

    return res.json({
      year,
      metrics: {
        managedAccounts: managedAccountIds.size,
        assignedPics: assignedPics.length,
        unassignedPics: unassignedPics.length,
        quotationMade,
        quotationChange: quotationMade - previousMonthQuotation,
      },
      monthlyQuotations,
      needsAction,
    });
  }),
);
