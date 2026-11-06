import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { Router } from "express";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { InAppNotification } from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizeCapability } from "../../middlewares/authorize-capability.middleware";
import { AppError } from "../../errors/app-error";

export const inAppNotificationsRouter = Router();
inAppNotificationsRouter.use(authorizeActiveRole(ROLES.ADMIN));

inAppNotificationsRouter.get(
  "/",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    const recipient = req.auth!.userId;
    const [items, unreadCount] = await Promise.all([
      InAppNotification.findAll({
        attributes: ["id", "title", "message", "target_path", "created_at", "read_at", "action_taken_at"],
        where: { recipient_subject: recipient },
        order: [["created_at", "DESC"]],
        limit: 50,
        raw: true,
      }),
      InAppNotification.count({ where: { recipient_subject: recipient, read_at: null } }),
    ]);
    return res.json({ items, unreadCount });
  })
);

inAppNotificationsRouter.patch(
  "/:id/read",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    const id = req.params.id;
    const notification = await InAppNotification.findOne({
      where: { id, recipient_subject: req.auth!.userId },
      attributes: ["id", "read_at"],
    });
    if (!notification) throw new AppError(404, "Notification not found");
    if (!notification.read_at) await notification.update({ read_at: new Date() });
    return res.json({ item: { id, read: true } });
  })
);

inAppNotificationsRouter.patch(
  "/:id/action-taken",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    const id = req.params.id;
    const notification = await InAppNotification.findOne({
      where: { id, recipient_subject: req.auth!.userId },
      attributes: ["id", "action_taken_at", "read_at"],
    });
    if (!notification) throw new AppError(404, "Notification not found");
    const now = new Date();
    await notification.update({ action_taken_at: now, read_at: notification.read_at ?? now });
    return res.json({ item: { id, action_taken_at: now.toISOString() } });
  })
);
