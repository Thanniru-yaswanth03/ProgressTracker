import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import connectDB from "../src/lib/db";
import { User } from "../src/models/User";
import { Section } from "../src/models/Section";
import { Task } from "../src/models/Task";
import { Activity } from "../src/models/Activity";
import { userService } from "../src/server/services/user.service";
import { sectionService } from "../src/server/services/section.service";
import { taskService } from "../src/server/services/task.service";
import { activityService } from "../src/server/services/activity.service";

async function runDeleteAllTasksVerification() {
  console.log("=================================================");
  console.log("   DELETE ALL TASKS & TENANT ISOLATION AUDIT     ");
  console.log("=================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName}${detail ? ` — ${detail}` : ""}`);
      failed++;
    }
  }

  const testUserIds: string[] = [];

  try {
    const conn = await connectDB();
    assert(conn.connection.readyState === 1, "MongoDB connected successfully");

    // 1. Create Isolated Test Tenants
    console.log("\n--- 1. Setting Up Multi-Tenant Test Users ---");
    const userA = await userService.registerUser({
      name: "Tenant A",
      email: `test_tenant_a_${Date.now()}@acceptance.test`,
      password: "Password123!",
    });
    const userB = await userService.registerUser({
      name: "Tenant B",
      email: `test_tenant_b_${Date.now()}@acceptance.test`,
      password: "Password123!",
    });

    testUserIds.push(userA.id, userB.id);
    assert(Boolean(userA.id && userB.id), "Created test tenants User A and User B");

    // 2. Create Sections
    const sectionA = await sectionService.createSection(userA.id, {
      name: "Project Apollo",
      color: "#f97316",
    });
    const sectionB = await sectionService.createSection(userB.id, {
      name: "Project Artemis",
      color: "#3b82f6",
    });

    // 3. Populate Tasks for User A (2 in section, 1 general)
    console.log("\n--- 2. Populating Tasks & Activities for User A and User B ---");
    const taskA1 = await taskService.createTask(userA.id, {
      title: "Apollo Rocket Staging",
      priority: "urgent",
      sectionId: sectionA.id,
    });
    const taskA2 = await taskService.createTask(userA.id, {
      title: "Apollo Fuel Check",
      priority: "high",
      sectionId: sectionA.id,
    });
    const taskA3 = await taskService.createTask(userA.id, {
      title: "Apollo Crew Briefing",
      priority: "medium",
    });

    // Mark taskA1 completed to generate activity
    await taskService.toggleTaskStatus(taskA1.id, userA.id, "completed");

    // Populate Tasks for User B (2 in sectionB)
    const taskB1 = await taskService.createTask(userB.id, {
      title: "Artemis Habitat Life Support",
      priority: "urgent",
      sectionId: sectionB.id,
    });
    const taskB2 = await taskService.createTask(userB.id, {
      title: "Artemis Rover Telemetry",
      priority: "medium",
      sectionId: sectionB.id,
    });
    await taskService.toggleTaskStatus(taskB1.id, userB.id, "completed");

    // Verify initial counts
    const userATasksInitial = await taskService.getTasks(userA.id);
    const userBTasksInitial = await taskService.getTasks(userB.id);
    assert(userATasksInitial.length === 3, "User A has 3 initial tasks");
    assert(userBTasksInitial.length === 2, "User B has 2 initial tasks");

    const userAActivitiesInitial = await activityService.getActivities(userA.id);
    assert(userAActivitiesInitial.length === 1, "User A has 1 completed task activity");

    // 4. Test Scoped Deletion: Delete all tasks in Section A for User A
    console.log("\n--- 3. Testing Section-Scoped Delete All Tasks ---");
    const sectionDeleteResult = await taskService.deleteAllTasks(userA.id, sectionA.id);
    assert(sectionDeleteResult.deletedCount === 2, "Deleted exactly 2 tasks in Section A");

    const userATasksAfterSection = await taskService.getTasks(userA.id);
    assert(userATasksAfterSection.length === 1, "User A now has exactly 1 task remaining");
    assert(userATasksAfterSection[0].title === "Apollo Crew Briefing", "General task preserved");

    // Check activity cleanup for taskA1
    const userAActivitiesAfterSection = await activityService.getActivities(userA.id);
    assert(userAActivitiesAfterSection.length === 0, "Activity for completed task in Section A was cleaned up");

    // Verify User B remained 100% untouched
    const userBTasksAfterSection = await taskService.getTasks(userB.id);
    assert(userBTasksAfterSection.length === 2, "User B still has exactly 2 tasks (tenant isolation verified)");

    // 5. Test Global Deletion: Delete all remaining tasks for User A
    console.log("\n--- 4. Testing Global Delete All Tasks for User A ---");
    const globalDeleteResult = await taskService.deleteAllTasks(userA.id);
    assert(globalDeleteResult.deletedCount === 1, "Deleted remaining 1 task for User A");

    const userATasksFinal = await taskService.getTasks(userA.id);
    assert(userATasksFinal.length === 0, "User A has 0 tasks remaining");

    // Repeat delete on empty state
    const emptyDeleteResult = await taskService.deleteAllTasks(userA.id);
    assert(emptyDeleteResult.deletedCount === 0, "Deleting on empty task list safely returns 0");

    // Verify User B still has all their data intact
    const userBTasksFinal = await taskService.getTasks(userB.id);
    assert(userBTasksFinal.length === 2, "User B tasks are 100% intact");
    const userBActivitiesFinal = await activityService.getActivities(userB.id);
    assert(userBActivitiesFinal.length === 1, "User B activities are 100% intact");

    console.log("\n--- 5. Verifying Validation Guards ---");
    let caughtInvalidUser = false;
    try {
      await taskService.deleteAllTasks("invalid-id");
    } catch {
      caughtInvalidUser = true;
    }
    assert(caughtInvalidUser, "Rejects invalid user ID with ValidationError");

  } catch (error) {
    console.error("Test execution failed:", error);
    failed++;
  } finally {
    // Teardown ephemeral test entities
    if (testUserIds.length > 0) {
      await Task.deleteMany({ userId: { $in: testUserIds } });
      await Activity.deleteMany({ userId: { $in: testUserIds } });
      await Section.deleteMany({ userId: { $in: testUserIds } });
      await User.deleteMany({ _id: { $in: testUserIds } });
    }
  }

  console.log("\n=================================================");
  console.log(`Results: ${passed} Passed, ${failed} Failed`);
  console.log("=================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runDeleteAllTasksVerification();
