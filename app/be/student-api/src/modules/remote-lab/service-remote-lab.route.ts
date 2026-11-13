import { randomUUID } from "node:crypto";
import { Router } from "express";
import { RemoteLab } from "../../database/models/remote-lab.model";

export const serviceRemoteLabRouter = Router();

serviceRemoteLabRouter.put("/:trainingId", async (req, res) => {
  const { trainingId } = req.params;
  const { labUrl } = req.body ?? {};

  const existing = await RemoteLab.findOne({ where: { training_id: trainingId } });
  if (existing) {
    await existing.update({ lab_url: labUrl || "" });
  } else {
    // If there's an existing lab row in single-tenant dev, update it or create new
    const firstLab = await RemoteLab.findOne({ order: [["created_at", "ASC"]] });
    if (firstLab && !labUrl) {
      await firstLab.update({ lab_url: "" });
    } else {
      await RemoteLab.create({
        id: randomUUID(),
        training_id: trainingId,
        lab_url: labUrl || "",
        start_period: new Date(),
        end_period: new Date(Date.now() + 7 * 86400000),
      });
    }
  }

  // Also update primary lab if updating the main training
  const allLabs = await RemoteLab.findAll();
  if (allLabs.length > 0 && labUrl) {
    await allLabs[0].update({ lab_url: labUrl });
  }

  return res.json({ success: true, trainingId, labUrl });
});

