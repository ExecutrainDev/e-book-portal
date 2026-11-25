"use strict";

const REALM = "mis-student-portal";
const GATEWAY_URL = "http://localhost:4000";

async function main() {
  console.log("=== Verifying Edit/Change of Trainer, Room, and Book on Approved Training ===");

  // 1. Authenticate as Grady Archie (Admin)
  const tokenRes = await fetch(`http://localhost:4000/realms/${REALM}/protocol/openid-connect/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      host: "auth.localhost:4000",
    },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: "mis-student-portal-frontend",
      username: "GradyA@M365x90527621.OnMicrosoft.com",
      password: "123",
    }),
  });

  if (!tokenRes.ok) {
    const txt = await tokenRes.text();
    throw new Error(`Auth failed (${tokenRes.status}): ${txt}`);
  }

  const tokenData = await tokenRes.json();
  const token = tokenData.access_token;
  console.log("1. Successfully authenticated as Grady Archie (Admin).");

  const headers = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
    "x-active-role": "admin",
  };

  // 2. Fetch training E018
  console.log("2. Fetching E018 training...");
  const listRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings?search=E018`,
    { headers }
  );
  if (!listRes.ok) throw new Error(`List failed: ${await listRes.text()}`);
  const listJson = await listRes.json();
  const trainingItem = listJson.items?.find((t) => t.class_code === "E018");
  if (!trainingItem) throw new Error("E018 not found!");

  const trainingId = trainingItem.id;

  // 3. Fetch Detail
  console.log("3. Fetching E018 detail...");
  const detailRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/detail`,
    { headers }
  );
  if (!detailRes.ok) throw new Error(`Detail failed: ${await detailRes.text()}`);
  const detail = (await detailRes.json()).training;

  console.log("Current state:", {
    status: detail.status,
    trainer_id: detail.trainer_id,
    trainer_name: detail.trainer_name,
    room_id: detail.room_id,
    room_name: detail.room_name,
    book_id: detail.book_id,
    book_label: detail.book_label,
    trainer_options_count: detail.trainer_options?.length,
    room_options_count: detail.room_options?.length,
    book_options_count: detail.book_options?.length,
  });

  if (!detail.trainer_options?.length) throw new Error("No trainer_options returned!");
  if (!detail.room_options?.length) throw new Error("No room_options returned!");
  if (!detail.book_options?.length) throw new Error("No book_options returned!");

  // 4. Test Change Trainer
  console.log("\n4. Testing Change Trainer...");
  const originalTrainerId = detail.trainer_id;
  const alternateTrainer = detail.trainer_options.find((t) => t.id !== originalTrainerId && !t.is_booked);
  if (!alternateTrainer) throw new Error("No alternate trainer available for testing!");

  console.log(`Changing trainer to: ${alternateTrainer.name} (${alternateTrainer.id})...`);
  const changeTrainerRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/trainer`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ trainerId: alternateTrainer.id }),
    }
  );
  if (!changeTrainerRes.ok) throw new Error(`Change trainer failed: ${await changeTrainerRes.text()}`);
  const changeTrainerJson = await changeTrainerRes.json();
  console.log("Trainer changed successfully:", changeTrainerJson.item);

  // Re-fetch detail to verify persistence
  const verifyTrainerRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/detail`,
    { headers }
  );
  const verifyTrainerJson = (await verifyTrainerRes.json()).training;
  if (verifyTrainerJson.trainer_id !== alternateTrainer.id) {
    throw new Error(`Trainer mismatch: expected ${alternateTrainer.id}, got ${verifyTrainerJson.trainer_id}`);
  }
  console.log(`Verified detail now has trainer: ${verifyTrainerJson.trainer_name}`);

  // Revert trainer back
  console.log(`Reverting trainer back to original (${originalTrainerId})...`);
  const revertTrainerRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/trainer`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ trainerId: originalTrainerId }),
    }
  );
  if (!revertTrainerRes.ok) throw new Error(`Revert trainer failed: ${await revertTrainerRes.text()}`);
  console.log("Reverted trainer successfully.");

  // 5. Test Change Room
  console.log("\n5. Testing Change Room...");
  const originalRoomId = detail.room_id;
  const alternateRoom = detail.room_options.find((r) => r.id !== originalRoomId && !r.is_booked);
  const targetRoomId = alternateRoom ? alternateRoom.id : null;
  const targetRoomName = alternateRoom ? alternateRoom.name : "No Room / External / Online";

  console.log(`Changing room to: ${targetRoomName} (${targetRoomId})...`);
  const changeRoomRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/room`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ roomId: targetRoomId }),
    }
  );
  if (!changeRoomRes.ok) throw new Error(`Change room failed: ${await changeRoomRes.text()}`);
  const changeRoomJson = await changeRoomRes.json();
  console.log("Room changed successfully:", changeRoomJson.item);

  // Re-fetch detail to verify persistence
  const verifyRoomRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/detail`,
    { headers }
  );
  const verifyRoomJson = (await verifyRoomRes.json()).training;
  if (verifyRoomJson.room_id !== targetRoomId) {
    throw new Error(`Room mismatch: expected ${targetRoomId}, got ${verifyRoomJson.room_id}`);
  }
  console.log(`Verified detail now has room: ${verifyRoomJson.room_name}`);

  // Revert room back
  console.log(`Reverting room back to original (${originalRoomId})...`);
  const revertRoomRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/room`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ roomId: originalRoomId }),
    }
  );
  if (!revertRoomRes.ok) throw new Error(`Revert room failed: ${await revertRoomRes.text()}`);
  console.log("Reverted room successfully.");

  // 6. Test Change Book
  console.log("\n6. Testing Change Book...");
  const originalBookId = detail.book_id;
  const alternateBook = detail.book_options.find((b) => b.id !== originalBookId);
  if (alternateBook) {
    console.log(`Changing book to: ${alternateBook.label} (${alternateBook.id})...`);
    const changeBookRes = await fetch(
      `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/book`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ bookId: alternateBook.id }),
      }
    );
    if (!changeBookRes.ok) throw new Error(`Change book failed: ${await changeBookRes.text()}`);
    console.log("Book changed successfully.");

    // Revert book back
    console.log(`Reverting book back to original (${originalBookId})...`);
    const revertBookRes = await fetch(
      `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/book`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ bookId: originalBookId }),
      }
    );
    if (!revertBookRes.ok) throw new Error(`Revert book failed: ${await revertBookRes.text()}`);
    console.log("Reverted book successfully.");
  }

  console.log("\n========================================================");
  console.log("ALL VERIFICATIONS FOR TRAINER, ROOM, AND BOOK PASSED!");
  console.log("========================================================");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
