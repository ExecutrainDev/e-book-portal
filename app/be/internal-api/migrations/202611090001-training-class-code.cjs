"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      const [overflowYears] = await queryInterface.sequelize.query(
        `SELECT class_year, COUNT(*)::integer AS training_count
         FROM (
           SELECT EXTRACT(YEAR FROM created_at AT TIME ZONE 'Asia/Jakarta')::integer AS class_year
           FROM training
         ) AS training_years
         GROUP BY class_year
         HAVING COUNT(*) > 999`,
        { transaction },
      );
      if (overflowYears.length) {
        throw new Error(`Cannot backfill Class Codes: a creation year already has more than 999 Trainings (${overflowYears.map((row) => row.class_year).join(", ")}).`);
      }

      await queryInterface.addColumn("training", "class_code_year", { type: Sequelize.INTEGER, allowNull: true }, { transaction });
      await queryInterface.addColumn("training", "class_code", { type: Sequelize.STRING(4), allowNull: true }, { transaction });
      await queryInterface.createTable("training_class_code_sequence", {
        number_year: { type: Sequelize.INTEGER, primaryKey: true, allowNull: false },
        last_number: { type: Sequelize.INTEGER, allowNull: false },
      }, { transaction });
      await queryInterface.sequelize.query(
        `ALTER TABLE training_class_code_sequence
         ADD CONSTRAINT ck_training_class_code_sequence_range
         CHECK (last_number BETWEEN 0 AND 999)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `WITH numbered_trainings AS (
           SELECT id,
                  EXTRACT(YEAR FROM created_at AT TIME ZONE 'Asia/Jakarta')::integer AS class_year,
                  ROW_NUMBER() OVER (
                    PARTITION BY EXTRACT(YEAR FROM created_at AT TIME ZONE 'Asia/Jakarta')::integer
                    ORDER BY created_at, id
                  )::integer AS class_number
           FROM training
         )
         UPDATE training AS target
         SET class_code_year = numbered.class_year,
             class_code = 'E' || LPAD(numbered.class_number::text, 3, '0')
         FROM numbered_trainings AS numbered
         WHERE target.id = numbered.id`,
        { transaction },
      );
      await queryInterface.changeColumn("training", "class_code_year", { type: Sequelize.INTEGER, allowNull: false }, { transaction });
      await queryInterface.changeColumn("training", "class_code", { type: Sequelize.STRING(4), allowNull: false }, { transaction });
      await queryInterface.addIndex("training", ["class_code_year", "class_code"], { name: "uq_training_class_code_year", unique: true, transaction });
      await queryInterface.sequelize.query(
        `INSERT INTO training_class_code_sequence (number_year, last_number)
         SELECT class_code_year, MAX(SUBSTRING(class_code FROM 2)::integer)
         FROM training
         GROUP BY class_code_year`,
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
      await queryInterface.removeIndex("training", "uq_training_class_code_year", { transaction });
      await queryInterface.dropTable("training_class_code_sequence", { transaction });
      await queryInterface.removeColumn("training", "class_code", { transaction });
      await queryInterface.removeColumn("training", "class_code_year", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
