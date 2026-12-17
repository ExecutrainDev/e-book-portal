import { Router } from "express";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { Course, CourseCategory } from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizeCapability } from "../../middlewares/authorize-capability.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";

export const courseCategoriesRouter = Router();

const PRODUCT_TYPES = [
  { code: "A", label: "Business User" },
  { code: "B", label: "Power User" },
  { code: "C", label: "Technical" },
  { code: "D", label: "Blended" },
  { code: "E", label: "Softskill" },
] as const;

courseCategoriesRouter.get("/", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE_CATEGORY", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "COURSE_CATEGORY", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (_auth, _req, res) => {
  const categories = await CourseCategory.findAll({
    attributes: ["id", "product_type"],
    include: [{ model: Course, as: "courses", attributes: ["id"], required: false }],
    order: [["product_type", "ASC"]],
  });
  const byType = new Map<string, { id: string; amount_courses: number }>();
  for (const category of categories) {
    const row = category.get({ plain: true }) as unknown as { id: string; product_type: string; courses?: Array<{ id: string }> };
    byType.set(row.product_type, { id: row.id, amount_courses: row.courses?.length ?? 0 });
  }
  const items = PRODUCT_TYPES.flatMap(({ code, label }) => {
    const row = byType.get(code);
    return row ? [{ id: row.id, product_type: code, product_type_label: label, amount_courses: row.amount_courses }] : [];
  });
  return res.json({ items, page: 1, pageSize: items.length, total: items.length });
}));
