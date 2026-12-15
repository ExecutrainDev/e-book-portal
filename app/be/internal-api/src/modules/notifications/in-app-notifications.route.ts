import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { Router } from "express";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { Op } from "sequelize";
import { InAppNotification, RequestForm } from "../../database/models";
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
        attributes: ["id", "event_key", "title", "message", "target_path", "created_at", "read_at", "action_taken_at"],
        where: { recipient_subject: recipient },
        order: [["created_at", "DESC"]],
        limit: 50,
        raw: true,
      }),
      InAppNotification.count({ where: { recipient_subject: recipient, read_at: null } }),
    ]);

    // Keep Action Required aligned with the current form state. Older notifications
    // may have been left pending even though their Request/Registration Form was
    // already approved, returned, or otherwise completed.
    const notificationItems = items as Array<{
      id: string;
      event_key: string;
      action_taken_at: Date | null;
    }>;
    const formIds = [...new Set(notificationItems.flatMap((item) => {
      if (item.action_taken_at) return [];
      const match = item.event_key.match(/^REQUEST_FORM_(?:SUBMITTED|SLA):([0-9a-f-]{36}):/i);
      return match ? [match[1]] : [];
    }))];

    if (formIds.length) {
      const forms = await RequestForm.findAll({
        attributes: ["id", "status"],
        where: { id: { [Op.in]: formIds } },
        raw: true,
      }) as unknown as Array<{ id: string; status: string }>;
      const waitingFormIds = new Set(forms.filter((form) => form.status === "WAITING").map((form) => form.id));
      const completedNotificationIds = notificationItems.flatMap((item) => {
        if (item.action_taken_at) return [];
        const formId = item.event_key.match(/^REQUEST_FORM_(?:SUBMITTED|SLA):([0-9a-f-]{36}):/i)?.[1];
        return formId && !waitingFormIds.has(formId) ? [item.id] : [];
      });

      if (completedNotificationIds.length) {
        const actionTakenAt = new Date();
        await InAppNotification.update(
          { action_taken_at: actionTakenAt },
          { where: { id: { [Op.in]: completedNotificationIds }, recipient_subject: recipient, action_taken_at: null } },
        );
        for (const item of notificationItems) {
          if (completedNotificationIds.includes(item.id)) item.action_taken_at = actionTakenAt;
        }
      }
    }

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
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async () => {
    throw new AppError(409, "Action Taken is recorded when Admin approves or returns the Request Form");
  })
);
