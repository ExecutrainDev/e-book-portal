import { Router } from "express";
import { SystemMonitorAlert } from "../../database/models/system-monitor-alert.model";

export const systemMonitoringRouter = Router();

function positiveInteger(value: unknown, fallback: number, maximum: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum ? parsed : null;
}

systemMonitoringRouter.get("/alerts", async (req, res, next) => {
  if (req.adminAuth?.role !== "mis-system-monitor") {
    return res.status(403).json({ message: "System monitoring access is required" });
  }

  const page = positiveInteger(req.query.page, 1, 1_000_000);
  const pageSize = positiveInteger(req.query.pageSize, 25, 100);
  if (page === null || pageSize === null) {
    return res.status(400).json({ message: "Invalid pagination; pageSize must be between 1 and 100" });
  }

  try {
    const result = await SystemMonitorAlert.findAndCountAll({
      order: [["created_at", "DESC"], ["id", "DESC"]],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });
    return res.json({
      items: result.rows.map((row) => row.get({ plain: true })),
      page,
      pageSize,
      total: result.count,
      totalPages: Math.ceil(result.count / pageSize),
    });
  } catch (error) {
    return next(error);
  }
});
