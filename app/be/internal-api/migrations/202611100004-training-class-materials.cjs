"use strict";

module.exports = {
  async up(qi, S) {
    const transaction = await qi.sequelize.transaction();
    try {
      await qi.changeColumn("class_material", "material_url", {
        type: S.STRING(2048),
        allowNull: false,
      }, { transaction });
      await qi.addColumn("class_material", "file_name", { type: S.STRING(255), allowNull: true }, { transaction });
      await qi.addColumn("class_material", "cloudinary_public_id", { type: S.STRING(255), allowNull: true }, { transaction });
      await qi.addColumn("class_material", "cloudinary_resource_type", { type: S.STRING(20), allowNull: true }, { transaction });
      await qi.addColumn("class_material", "cloudinary_format", { type: S.STRING(20), allowNull: true }, { transaction });
      await qi.addColumn("class_material", "uploaded_by_subject", { type: S.STRING(255), allowNull: true }, { transaction });
      await qi.addColumn("class_material", "shared_at", { type: S.DATE, allowNull: true }, { transaction });
      await qi.addIndex("class_material", ["training_id", "shared_at"], { name: "ix_class_material_training_shared", transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(qi, S) {
    const transaction = await qi.sequelize.transaction();
    try {
      await qi.removeIndex("class_material", "ix_class_material_training_shared", { transaction });
      for (const column of ["shared_at", "uploaded_by_subject", "cloudinary_format", "cloudinary_resource_type", "cloudinary_public_id", "file_name"]) {
        await qi.removeColumn("class_material", column, { transaction });
      }
      await qi.changeColumn("class_material", "material_url", { type: S.STRING(255), allowNull: false }, { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
