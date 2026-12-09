"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("certificate_course_alias");
    if (!columns.training_id) {
      await queryInterface.addColumn("certificate_course_alias", "training_id", {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "training", key: "id" },
        onDelete: "CASCADE",
      });
    }
    for (const index of await queryInterface.showIndex("certificate_course_alias")) {
      const fields = index.fields?.map(field => field.attribute ?? field.name) ?? [];
      if (index.unique && fields.length === 1 && fields[0] === "course_id") {
        await queryInterface.removeIndex("certificate_course_alias", index.name);
      }
    }
    await queryInterface.changeColumn("certificate_course_alias", "course_id", {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: "course", key: "id" },
      onDelete: "CASCADE",
    });
    await queryInterface.sequelize.query(`
      UPDATE certificate_course_alias alias
      SET training_id = (
        SELECT training.id
        FROM training
        WHERE training.course_id = alias.course_id
          AND training.status NOT IN ('DRAFT', 'CANCELLED')
        ORDER BY training.created_at ASC, training.id ASC
        LIMIT 1
      )
      WHERE alias.training_id IS NULL
    `);
    await queryInterface.sequelize.query(`
      INSERT INTO certificate_course_alias (course_id, training_id, alias_name, created_at, updated_at)
      SELECT NULL, training.id, alias.alias_name, alias.created_at, alias.updated_at
      FROM certificate_course_alias alias
      JOIN training ON training.course_id = alias.course_id
      WHERE alias.training_id IS NOT NULL
        AND training.status NOT IN ('DRAFT', 'CANCELLED')
        AND training.id <> alias.training_id
        AND NOT EXISTS (
          SELECT 1 FROM certificate_course_alias existing
          WHERE existing.training_id = training.id
        )
    `);
    await queryInterface.addIndex("certificate_course_alias", ["training_id"], {
      name: "uq_certificate_course_alias_training_id",
      unique: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex("certificate_course_alias", "uq_certificate_course_alias_training_id");
    const columns = await queryInterface.describeTable("certificate_course_alias");
    if (columns.training_id) {
      await queryInterface.sequelize.query("DELETE FROM certificate_course_alias WHERE course_id IS NULL");
      await queryInterface.removeColumn("certificate_course_alias", "training_id");
    }
    await queryInterface.changeColumn("certificate_course_alias", "course_id", {
      type: Sequelize.UUID,
      allowNull: false,
      references: { model: "course", key: "id" },
      onDelete: "CASCADE",
    });
    await queryInterface.addIndex("certificate_course_alias", ["course_id"], { unique: true });
  },
};
