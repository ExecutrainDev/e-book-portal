"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const formColumns = await queryInterface.describeTable("request_form_course");
    if (!formColumns.class_format) {
      await queryInterface.addColumn("request_form_course", "class_format", {
        type: Sequelize.STRING(20), allowNull: true,
      });
    }
    await queryInterface.sequelize.query(`
      UPDATE request_form_course rfc
      SET class_format = CASE
        WHEN rfc.delivery_type IN ('ONLINE_PUBLIC', 'ONLINE_PRIVATE') OR rfc.location_type = 'ONLINE' THEN 'ONLINE'
        WHEN rfc.delivery_type = 'INHOUSE' AND EXISTS (
          SELECT 1
          FROM request_form rf
          JOIN quotation q ON q.id = rf.quotation_id
          WHERE rf.id = rfc.request_form_id AND q.class_type = 'INHOUSE'
        ) THEN 'INHOUSE'
        WHEN rfc.delivery_type = 'INHOUSE' THEN 'HYBRID'
        ELSE 'OFFLINE'
      END
      WHERE rfc.class_format IS NULL
    `);
    await queryInterface.changeColumn("request_form_course", "class_format", {
      type: Sequelize.STRING(20), allowNull: false, defaultValue: "OFFLINE",
    });

    const trainingColumns = await queryInterface.describeTable("training");
    if (!trainingColumns.class_format) {
      await queryInterface.addColumn("training", "class_format", {
        type: Sequelize.STRING(20), allowNull: true,
      });
    }
    await queryInterface.sequelize.query(`
      UPDATE training t
      SET class_format = COALESCE(rfc.class_format,
        CASE WHEN t.training_type IN ('ONLINE_PUBLIC', 'ONLINE_PRIVATE') THEN 'ONLINE'
             WHEN t.training_type = 'INHOUSE' THEN 'INHOUSE' ELSE 'OFFLINE' END)
      FROM request_form_course rfc
      WHERE rfc.request_form_id = t.request_form_id
        AND rfc.course_id = t.course_id
        AND t.class_format IS NULL
    `);
    await queryInterface.sequelize.query(`
      UPDATE training SET class_format = CASE
        WHEN training_type IN ('ONLINE_PUBLIC', 'ONLINE_PRIVATE') THEN 'ONLINE'
        WHEN training_type = 'INHOUSE' THEN 'INHOUSE'
        ELSE 'OFFLINE' END
      WHERE class_format IS NULL
    `);
    await queryInterface.changeColumn("training", "class_format", {
      type: Sequelize.STRING(20), allowNull: false, defaultValue: "OFFLINE",
    });

    const participantColumns = await queryInterface.describeTable("participant");
    if (!participantColumns.delivery_mode) {
      await queryInterface.addColumn("participant", "delivery_mode", {
        type: Sequelize.STRING(20), allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    for (const [table, column] of [["participant", "delivery_mode"], ["training", "class_format"], ["request_form_course", "class_format"]]) {
      const columns = await queryInterface.describeTable(table);
      if (columns[column]) await queryInterface.removeColumn(table, column);
    }
  },
};
