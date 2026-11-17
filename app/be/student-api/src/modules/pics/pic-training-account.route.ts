import { Router } from "express";
import { ROLES } from "@mis/shared-types";
import { PicAccountAssignment, PicProfile } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { requestGatewayService } from "../../integrations/api-gateway/gateway-service.client";

export const picTrainingAccountRouter = Router();

picTrainingAccountRouter.get("/me/training-account", authorizedBusinessHandler([ROLES.PIC], async (auth, _req, res) => {
  const profile = await PicProfile.findOne({ where: { keycloak_subject: auth.userId, status: "ACTIVE" }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Active PIC profile not found");
  const assignments = await PicAccountAssignment.findAll({ where: { pic_profile_id: profile.id, ended_at: null }, attributes: ["account_id"] });
  if (assignments.length > 1) throw new AppError(409, "PIC has more than one active Account assignment");
  if (!assignments.length) return res.json({ accountName: null, items: [] });
  const result = await requestGatewayService<{ accountName: string; items: unknown[] }>(
    "/api/v1/internal-service/pic-training-account/me", auth,
    { method: "POST", body: { accountId: assignments[0].account_id }, timeoutMs: 15_000 },
  );
  return res.json(result);
}));
