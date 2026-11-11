import { Router } from "express";
import Joi from "joi";
import { ROLES } from "@mis/shared-types";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { requestGatewayService } from "../../integrations/api-gateway/gateway-service.client";

export const studentTrainingMaterialsRouter = Router();

studentTrainingMaterialsRouter.get("/me/trainings/:trainingId/materials", authorizedBusinessHandler([ROLES.STUDENT], async (auth, req, res) => {
  const { error } = Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).required().validate(req.params.trainingId);
  if (error) throw new AppError(400, "Choose a valid Training");
  const result = await requestGatewayService<{ items: Array<{ id: string; name: string; downloadUrl: string; sharedAt: string }> }>(
    `/api/v1/internal-service/training-materials/me/trainings/${encodeURIComponent(req.params.trainingId)}`,
    auth,
  );
  return res.json(result);
}));
