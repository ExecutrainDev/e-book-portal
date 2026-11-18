import { Router } from "express";
import { ROLES } from "@mis/shared-types";
import { PicAccountAssignment, PicProfile } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { requestGatewayService } from "../../integrations/api-gateway/gateway-service.client";

export const picTrainingReportsRouter = Router();

picTrainingReportsRouter.get("/me/training-reports", authorizedBusinessHandler([ROLES.PIC], async (auth, _req, res) => {
  const profile = await PicProfile.findOne({ where: { keycloak_subject: auth.userId, status: "ACTIVE" }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Active PIC profile not found");
  const assignments = await PicAccountAssignment.findAll({ where: { pic_profile_id: profile.id, ended_at: null }, attributes: ["account_id"] });
  const accountIds = [...new Set(assignments.map(assignment => assignment.account_id))];
  if (!accountIds.length) return res.json({ items: [] });
  const result = await requestGatewayService<{ items: Array<{ trainingId: string; classCode: string; year: number; courseName: string; requestFormNumber: string | null; trainerNote: string; accountName: string | null; sessions: Array<{ startsAt: string; endsAt: string }> }> }>(
    "/api/v1/internal-service/training-reports/me",
    auth,
    { method: "POST", body: { accountIds } },
  );
  return res.json(result);
}));
