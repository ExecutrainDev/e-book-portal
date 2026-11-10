require("dotenv").config();
const { keycloakAccountProvisioner } = require("../dist/modules/accounts/keycloak-account-provisioner");
const { sendRequestFormSubmissionEmail } = require("../dist/modules/request-forms/request-form-email.service");
const { env } = require("../dist/config/env");

async function main() {
  console.log("=== MIS ExecuTrain Admin Email Notification Tester ===");
  console.log("Checking SMTP configuration:");
  console.log("- Host:", env.mailHost || "(not set)");
  console.log("- Port:", env.mailPort);
  console.log("- Username:", env.mailUsername ? `${env.mailUsername.slice(0, 4)}***` : "(not set)");
  console.log("- From:", env.mailFromAddress || "(not set)");

  console.log("\nFetching Keycloak users with role 'admin'...");
  try {
    const admins = await keycloakAccountProvisioner.listRoleMembers("admin");
    console.log(`Found ${admins.length} admin account(s):`);
    for (const admin of admins) {
      console.log(`  - Username: ${admin.username}, Email: ${admin.email || "(no email)"}, Enabled: ${admin.enabled}`);
    }

    const testFormType = process.argv[2]?.toUpperCase() === "REGISTRATION" ? "REGISTRATION" : "REQUEST";
    console.log(`\nDispatching test ${testFormType === "REGISTRATION" ? "Registration Form" : "Request Form"} notification email...`);

    const result = await sendRequestFormSubmissionEmail({
      requestFormId: "00000000-0000-0000-0000-000000000000",
      formType: testFormType,
      requestFormNumber: testFormType === "REGISTRATION" ? "REG/TEST/001" : "RF/TEST/001",
      accountName: "PT Global Tech Solutions (Test)",
      trainingTitle: "Data Engineering Masterclass",
      submittedAt: new Date(),
      submittedBy: {
        name: "Sales Tester",
        email: "sales.tester@executrain.co.id",
      },
    });

    console.log("\nResult:");
    console.log("- Sent count:", result.sent);
    console.log("- Recipients:", result.recipients);
    console.log("\n=== Test Completed ===");
  } catch (err) {
    console.error("Test failed with error:", err);
    process.exit(1);
  }
}

main();

