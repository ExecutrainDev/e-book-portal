import { Router } from "express";
import { ROLES } from "@mis/shared-types";
import { RemoteLab } from "../../database/models/remote-lab.model";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { requestGatewayService } from "../../integrations/api-gateway/gateway-service.client";

export const remoteLabRouter = Router();

remoteLabRouter.get("/me/remote-labs", authorizedBusinessHandler([ROLES.STUDENT], async (auth, _req, res) => {
  const { trainingIds } = await requestGatewayService<{ trainingIds: string[] }>("/api/v1/internal-service/training-materials/me/training-ids", auth);
  if (!trainingIds.length) return res.json({ activeLab: null, items: [] });
  const labs = await RemoteLab.findAll({
    where: { training_id: trainingIds },
    order: [["created_at", "DESC"]],
  });

  const primaryLab = labs.length ? labs[0] : null;

  const activeLab = primaryLab ? {
    id: primaryLab.id,
    trainingId: primaryLab.training_id,
    courseName: "Training Lab Environment",
    labUrl: primaryLab.lab_url,
    startPeriod: primaryLab.start_period,
    endPeriod: primaryLab.end_period,
    isActive: Boolean(primaryLab.lab_url),
    trainerName: "Sarah Jenkins",
    classCode: "",
    isSharedByTrainer: true,
  } : null;

  return res.json({
    activeLab,
    items: labs.map((l) => ({
      id: l.id,
      trainingId: l.training_id,
      labUrl: l.lab_url,
      startPeriod: l.start_period,
      endPeriod: l.end_period,
    })),
  });
}));

