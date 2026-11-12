"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.addColumn("request_form", "field_pic_name", {
        type: Sequelize.STRING(255),
        allowNull: true,
      }, { transaction });
      await queryInterface.addColumn("request_form", "field_pic_number", {
        type: Sequelize.STRING(50),
        allowNull: true,
      }, { transaction });

      // Move values saved by the earlier UI out of RequestFormCourse.special_instruction.
      await queryInterface.sequelize.query(
        `UPDATE request_form AS rf
         SET field_pic_name = COALESCE(
               rf.field_pic_name,
               (regexp_match(rfc.special_instruction, E'(?:^|\\n)(?:Field )?PIC Name:[ \\t]*([^\\r\\n]+)', 'i'))[1]
             ),
             field_pic_number = COALESCE(
               rf.field_pic_number,
               (regexp_match(rfc.special_instruction, E'(?:^|\\n)(?:Field )?PIC Number:[ \\t]*([^\\r\\n]+)', 'i'))[1]
             )
         FROM request_form_course AS rfc
         WHERE rfc.request_form_id = rf.id
           AND rf.quotation_id IS NULL
           AND rfc.special_instruction ~* E'(^|\\n)(Field )?PIC (Name|Number):'`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `UPDATE request_form_course AS rfc
         SET special_instruction = NULLIF(
           BTRIM(
             regexp_replace(
               rfc.special_instruction,
               E'(^|\\n)(Field )?PIC (Name|Number):[^\\r\\n]*(\\n|$)',
               E'\\1',
               'gi'
             ),
             E'\\n\\r\\t '
           ),
           ''
         )
         FROM request_form AS rf
         WHERE rf.id = rfc.request_form_id
           AND rf.quotation_id IS NULL
           AND rfc.special_instruction ~* E'(^|\\n)(Field )?PIC (Name|Number):'`,
        { transaction },
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.sequelize.query(
        `UPDATE request_form_course AS rfc
         SET special_instruction = NULLIF(
           BTRIM(
             CONCAT_WS(
               E'\\n',
               NULLIF('Field PIC Name: ' || rf.field_pic_name, 'Field PIC Name: '),
               NULLIF('Field PIC Number: ' || rf.field_pic_number, 'Field PIC Number: '),
               NULLIF(BTRIM(rfc.special_instruction), '')
             ),
             E'\\n\\r\\t '
           ),
           ''
         )
         FROM request_form AS rf
         WHERE rfc.request_form_id = rf.id
           AND rf.quotation_id IS NULL
           AND (rf.field_pic_name IS NOT NULL OR rf.field_pic_number IS NOT NULL)`,
        { transaction },
      );
      await queryInterface.removeColumn("request_form", "field_pic_number", { transaction });
      await queryInterface.removeColumn("request_form", "field_pic_name", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
