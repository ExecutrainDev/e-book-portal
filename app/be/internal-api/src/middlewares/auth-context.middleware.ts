import type { NextFunction, Request, Response } from "express";
import { isBusinessRole, isInternalRole, ROLES, type Role } from "@mis/shared-types";
import { env } from "../config/env";

export function authContext(req: Request, res: Response, next: NextFunction) {
  if (req.header("x-gateway-secret") !== env.gatewaySharedSecret) {
    return res.status(401).json({ message: "Request must come through API Gateway" });
  }

  const userId = req.header("x-auth-user-id");
  if (!userId) {
    return res.status(401).json({ message: "Missing authenticated user context" });
  }

  const forwardedRoles = (req.header("x-auth-user-roles") ?? "").split(",").filter(Boolean);
  if (forwardedRoles.length === 0 || !forwardedRoles.every(isBusinessRole)) {
    return res.status(403).json({ message: "Invalid authenticated role context" });
  }

  const roles = forwardedRoles as Role[];
  const activeRole = req.header("x-auth-active-role");
  // External-role access is limited to exact portal operations implemented here.
  const isTrainerLoginSync = req.method === "POST"
    && req.originalUrl?.split("?")[0] === "/api/v1/internal/trainers/portal-login";
  const requestPath = req.originalUrl?.split("?")[0] ?? "";
  const isStudentAttendanceRequest = (req.method === "GET" && requestPath === "/api/v1/internal/attendance/me")
    || (req.method === "POST" && /^\/api\/v1\/internal\/attendance\/me\/sessions\/[0-9a-f-]+\/check-in$/i.test(requestPath));
  const isStudentAssessmentRequest = (req.method === "GET" && requestPath === "/api/v1/internal/assessments/me")
    || (req.method === "POST" && /^\/api\/v1\/internal\/assessments\/me\/[0-9a-f-]+\/submission$/i.test(requestPath));
  const isStudentEvaluationRequest = (req.method === "GET" && requestPath === "/api/v1/internal/evaluations/me")
    || (req.method === "POST" && requestPath === "/api/v1/internal/evaluations/me");
  const isStudentCoursewareRequest = req.method === "GET"
    && /^\/api\/v1\/internal\/courseware\/me(?:\/[0-9a-f-]+\/(?:materials\/[0-9a-f-]+\/document|syllabus\/document)(?:\/pages\/\d+)?)?$/i.test(requestPath);
  const isStudentProfileRequest = (req.method === "GET" && requestPath === "/api/v1/internal/student-profile/me")
    || (req.method === "POST" && requestPath === "/api/v1/internal/student-profile/me/password");
  const isStudentCourseHistoryRequest = req.method === "GET" && requestPath === "/api/v1/internal/course-history/me";
  const isStudentCertificateDocumentRequest = req.method === "GET"
    && /^\/api\/v1\/internal\/certificates\/me\/[0-9a-f-]+\/document$/i.test(requestPath);
  const isStudentPortalRequest = (activeRole === ROLES.STUDENT && (isStudentAttendanceRequest || isStudentAssessmentRequest || isStudentEvaluationRequest || isStudentCoursewareRequest || isStudentProfileRequest || isStudentCourseHistoryRequest || isStudentCertificateDocumentRequest));
  const isPicRecapRequest = activeRole === ROLES.PIC
    && req.method === "GET"
    && /^\/api\/v1\/internal\/trainers\/me\/trainings\/[0-9a-f-]+\/recap-(pdf|data)$/i.test(requestPath);
  const activeRoleAllowed = isInternalRole(activeRole)
    || (isTrainerLoginSync && activeRole === ROLES.TRAINER)
    || isStudentPortalRequest
    || isPicRecapRequest;
  if (!activeRoleAllowed || !roles.includes(activeRole as Role)) {
    return res.status(403).json({ message: "Active role is not allowed for the internal API" });
  }

  req.auth = {
    userId,
    email: req.header("x-auth-user-email") || undefined,
    roles,
    activeRole,
  };

  next();
}
