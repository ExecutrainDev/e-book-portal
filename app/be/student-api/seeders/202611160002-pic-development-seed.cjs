"use strict";

const picProfile = {
  id: "7e71d4e0-0000-4000-8000-000000000001",
  keycloak_subject: "7e71d4e0-2b43-4563-ae20-3d8f5b9d27fb",
  name: "Yudi Prasetya",
  email: "pic@executrain.co.id",
  status: "ACTIVE",
  position: "PIC",
  phone_number: "+62 812-3456-7890",
  created_at: new Date(),
  updated_at: new Date(),
};

const picAssignment = {
  id: "7e71d4e0-0000-4000-8000-000000000002",
  pic_profile_id: "7e71d4e0-0000-4000-8000-000000000001",
  account_id: "10000000-0000-4000-8000-000000000005", // PT Hexindo Adiperkasa
  assigned_at: new Date(),
  created_at: new Date(),
  updated_at: new Date(),
};

module.exports = {
  async up(queryInterface) {
    const environment = process.env.NODE_ENV || "development";
    if (!["development", "test"].includes(environment)) {
      throw new Error("PIC sample data is restricted to development/test.");
    }

    const [existingProfile] = await queryInterface.sequelize.query(
      "SELECT id FROM pic_profile WHERE email = :email OR keycloak_subject = :sub",
      { replacements: { email: picProfile.email, sub: picProfile.keycloak_subject } }
    );
    if (!existingProfile.length) {
      await queryInterface.bulkInsert("pic_profile", [picProfile]);
    }

    const [existingAssignment] = await queryInterface.sequelize.query(
      "SELECT id FROM pic_account_assignment WHERE pic_profile_id = :picId",
      { replacements: { picId: picProfile.id } }
    );
    if (!existingAssignment.length) {
      await queryInterface.bulkInsert("pic_account_assignment", [picAssignment]);
    }
  },

  async down(queryInterface) {
    if (!["development", "test"].includes(process.env.NODE_ENV || "development")) {
      throw new Error("PIC sample data is restricted to development/test.");
    }
    await queryInterface.bulkDelete("pic_account_assignment", { pic_profile_id: picProfile.id });
    await queryInterface.bulkDelete("pic_profile", { id: picProfile.id });
  },
};
