import { Router } from "express";
import { ROLES } from "@mis/shared-types";
import { RemoteLab } from "../../database/models/remote-lab.model";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";

export const remoteLabRouter = Router();

remoteLabRouter.get("/me/remote-labs", authorizedBusinessHandler([ROLES.STUDENT], async (_auth, _req, res) => {
  const labs = await RemoteLab.findAll({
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

