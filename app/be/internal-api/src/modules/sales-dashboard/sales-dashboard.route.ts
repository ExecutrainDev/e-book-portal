import { Router } from "express";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { Account, RequestForm, SecurityAccessLog, SecurityAccessLogArchive } from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { studentPicClient } from "../../integrations/student-api/student-api.client";

export const salesDashboardRouter = Router();

const HOUR = 60 * 60 * 1000;
const JAKARTA_OFFSET = 7 * HOUR;
function monthRange(year: number, monthIndex: number) {
  return {
    start: new Date(Date.UTC(year, monthIndex, 1) - JAKARTA_OFFSET),
    end: new Date(Date.UTC(year, monthIndex + 1, 1) - JAKARTA_OFFSET),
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

    const [allPics, activeAccountCount] = await Promise.all([
      studentPicClient.list(auth),
      Account.count({ where: { status: "ACTIVE" } }),
    ]);

    const activeAssignmentIds = (pic: (typeof allPics.items)[number]) =>
      pic.assignments.filter((assignment) => !assignment.ended_at).map((assignment) => assignment.account_id);
    const currentPics = allPics.items.filter((pic) => pic.status !== "INACTIVE");
    const picAccountIds = [...new Set(currentPics.flatMap(activeAssignmentIds))];
    const picAccounts = picAccountIds.length
      ? await Account.findAll({ where: { id: { [Op.in]: picAccountIds }, status: "ACTIVE" }, attributes: ["id", "name"], raw: true })
      : [];
    const accountNames = new Map<string, string>(picAccounts.map((account): [string, string] => [account.id, account.name]));
    const assignedPics = currentPics.filter((pic) => activeAssignmentIds(pic).some((id) => accountNames.has(id)));
    const unassignedPics = currentPics.filter((pic) => !assignedPics.includes(pic));

    const now = new Date();
    const { year: currentYear, monthIndex: currentMonthIndex } = currentJakartaMonth(now);
    const currentRange = monthRange(year, 0);
    const previousRange = monthRange(year - 1, 0);
    const yearStart = monthRange(year, 0).start;
    const yearEnd = monthRange(year, 11).end;
    const formWhere = { created_by_subject: auth.userId, form_type: { [Op.in]: ["REQUEST", "REGISTRATION"] } };
    const [formMade, previousYearForms, yearlyForms] = await Promise.all([
      RequestForm.count({ where: { ...formWhere, created_at: { [Op.gte]: yearStart, [Op.lt]: yearEnd } } }),
      RequestForm.count({ where: { ...formWhere, created_at: { [Op.gte]: previousRange.start, [Op.lt]: currentRange.start } } }),
      RequestForm.findAll({
        where: { ...formWhere, created_at: { [Op.gte]: yearStart, [Op.lt]: yearEnd } },
        attributes: ["created_at"],
        raw: true,
      }),
    ]);
    const monthlyForms = Array.from({ length: 12 }, () => 0);
    for (const form of yearlyForms) {
      const date = new Date(form.created_at);
      const jakartaYear = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", year: "numeric" }).format(date));
      if (jakartaYear !== year) continue;
      const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", month: "numeric" }).format(date)) - 1;
      if (month >= 0 && month < 12) monthlyForms[month] += 1;
    }

    const assignedPicSubjects = assignedPics.map((pic) => pic.keycloak_subject).filter(Boolean);
    const successfulLogins = assignedPicSubjects.length
      ? await Promise.all([
          SecurityAccessLog.findAll({
            where: {
              actor_subject: { [Op.in]: assignedPicSubjects },
              event_type: "LOGIN",
              outcome: "SUCCESS",
            },
            attributes: ["actor_subject"],
            group: ["actor_subject"],
            raw: true,
          }),
          SecurityAccessLogArchive.findAll({
            where: {
              actor_subject: { [Op.in]: assignedPicSubjects },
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
    const needsAction = assignedPics
      .filter((pic) => !loggedInSubjects.has(pic.keycloak_subject))
      .map((pic) => ({
        id: pic.id,
        name: pic.name,
        email: pic.email,
        accountName: [...new Set(activeAssignmentIds(pic).map((id) => accountNames.get(id)).filter(Boolean))].join(", "),
      }))
      .slice(0, 10);

    return res.json({
      year,
      metrics: {
        activeAccounts: activeAccountCount,
        assignedPics: assignedPics.length,
        unassignedPics: unassignedPics.length,
        formMade,
        formChange: formMade - previousYearForms,
      },
      monthlyForms,
      needsAction,
    });
  }),
);
