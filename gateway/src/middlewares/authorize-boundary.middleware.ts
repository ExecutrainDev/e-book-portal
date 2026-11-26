import type { NextFunction, Request, Response } from "express";
import { ROLES, type Role } from "@mis/shared-types";
import { isRoleWithinBoundary } from "../auth/active-role";
import { INTERNAL_ROLES } from "../auth/roles";

export function authorizeBoundary(allowedRoles: readonly Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!isRoleWithinBoundary(req.auth?.activeRole, allowedRoles)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  };
}

/** Allow only the Student self-service operations hosted by the Internal API. */
export function authorizeInternalBoundary(req: Request, res: Response, next: NextFunction) {
  const path = req.originalUrl?.split("?")[0] ?? "";
  const isStudentCoursewareDocumentRead = req.method === "GET"
    && /^\/api\/v1\/internal\/courseware\/me\/[0-9a-f-]+\/(?:materials\/[0-9a-f-]+\/document|(?:book|syllabus)\/document)(?:\/pages\/\d+)?$/i.test(path);
  const isStudentRead = req.method === "GET" && (
    path === "/api/v1/internal/attendance/me"
    || path === "/api/v1/internal/assessments/me"
    || path === "/api/v1/internal/evaluations/me"
    || path === "/api/v1/internal/courseware/me"
    || isStudentCoursewareDocumentRead
    || path === "/api/v1/internal/student-profile/me"
    || path === "/api/v1/internal/course-history/me"
  );
  const isStudentWrite = req.method === "POST" && (
    /^\/api\/v1\/internal\/attendance\/me\/sessions\/[0-9a-f-]+\/check-in$/i.test(path)
    || /^\/api\/v1\/internal\/assessments\/me\/[0-9a-f-]+\/submission$/i.test(path)
    || path === "/api/v1/internal/evaluations/me"
    || path === "/api/v1/internal/student-profile/me/password"
  );
  if (req.auth?.activeRole === ROLES.STUDENT && (isStudentRead || isStudentWrite)) return next();
  const isStudentCertificateDocument = req.method === "GET"
    && /^\/api\/v1\/internal\/certificates\/me\/[0-9a-f-]+\/document$/i.test(path);
  if (req.auth?.activeRole === ROLES.STUDENT && isStudentCertificateDocument) return next();
  const isPicRecapRead = req.method === "GET" && (
    /^\/api\/v1\/internal\/trainers\/me\/trainings\/[0-9a-f-]+\/recap-(pdf|data)$/i.test(path)
  );
  if (req.auth?.activeRole === ROLES.PIC && isPicRecapRead) return next();
  if (!isRoleWithinBoundary(req.auth?.activeRole, INTERNAL_ROLES)) {
    return res.status(403).json({ message: "Forbidden" });
  }
  return next();
}
