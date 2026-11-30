import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app";
import { User } from "../src/models/User";
import { Intern } from "../src/models/Intern";
import { Cohort } from "../src/models/Cohort";
import { Task } from "../src/models/Task";
import { Submission } from "../src/models/Submission";
import {
  createUserAndLogin,
  createCohort,
  createInternUser,
  createTask,
} from "./helpers";

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
});

afterEach(async () => {
  await Submission.deleteMany({});
  await Task.deleteMany({});
  await Intern.deleteMany({});
  await Cohort.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
});

// a task body that is valid for the cohort that createCohort makes
function taskBody(cohortId: string, overrides = {}) {
  return {
    cohortId,
    domain: "MERN / MEAN Stack",
    weekNumber: 4,
    title: "Weekly tasks and submissions",
    brief: "Create tasks and let interns submit links.",
    releaseAt: "2026-11-23T00:00:00Z",
    dueAt: "2026-12-07T00:00:00Z",
    ...overrides,
  };
}

describe("task routes are admin only", () => {
  it("rejects a request with no token (401)", async () => {
    const res = await request(app).get("/api/tasks");
    expect(res.status).toBe(401);
  });

  const routes = [
    ["get", "/api/tasks"],
    ["post", "/api/tasks"],
    ["get", "/api/tasks/123"],
    ["patch", "/api/tasks/123"],
    ["delete", "/api/tasks/123"],
    ["get", "/api/tasks/123/submissions"],
  ] as const;

  it.each(routes)("an intern cannot call %s %s (403)", async (method, url) => {
    const intern = await createUserAndLogin("intern@example.com", "intern");
    const res = await request(app)
      [method](url)
      .set("Authorization", `Bearer ${intern.token}`);
    expect(res.status).toBe(403);
  });
});

describe("create and read", () => {
  it("creates a task and shows the cohort name", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();

    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`)
      .send(taskBody(cohortId));

    expect(res.status).toBe(201);
    expect(res.body.weekNumber).toBe(4);
    expect(res.body.cohort.name).toBe("Batch 2026-27");
  });

  it("gives 409 for a second task in the same cohort, domain and week", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`)
      .send(taskBody(cohortId));

    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`)
      .send(taskBody(cohortId));
    expect(res.status).toBe(409);
  });

  it("gives 400 when the domain is not in the cohort", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`)
      .send(taskBody(cohortId, { domain: "Cooking" }));
    expect(res.status).toBe(400);
  });

  it("gives 404 when the cohort does not exist", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`)
      .send(taskBody(new mongoose.Types.ObjectId().toString()));
    expect(res.status).toBe(404);
  });

  it("gives 400 for a week number above 8", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`)
      .send(taskBody(cohortId, { weekNumber: 9 }));
    expect(res.status).toBe(400);
  });

  it("gives 400 when the due date is before the release date", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`)
      .send(taskBody(cohortId, { dueAt: "2026-11-01T00:00:00Z" }));
    expect(res.status).toBe(400);
  });

  it("lists the tasks in week order", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    await createTask(cohortId, -1, 7, 2);
    await createTask(cohortId, -1, 7, 1);

    const res = await request(app)
      .get("/api/tasks")
      .set("Authorization", `Bearer ${admin.token}`);

    expect(res.status).toBe(200);
    expect(res.body.map((t: { weekNumber: number }) => t.weekNumber)).toEqual([
      1, 2,
    ]);
  });

  it("filters the list by domain", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    await createTask(cohortId, -1, 7, 1, "MERN / MEAN Stack");
    await createTask(cohortId, -1, 7, 1, "UI / UX Design");

    const res = await request(app)
      .get("/api/tasks")
      .query({ domain: "UI / UX Design" })
      .set("Authorization", `Bearer ${admin.token}`);

    expect(res.body.length).toBe(1);
    expect(res.body[0].domain).toBe("UI / UX Design");
  });

  it("gets one task by id", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7, 3);

    const res = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${admin.token}`);

    expect(res.status).toBe(200);
    expect(res.body.weekNumber).toBe(3);
  });

  it("gives 404 for an id that does not exist", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .get(`/api/tasks/${fakeId}`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
  });

  it("gives 400 for an invalid id", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const res = await request(app)
      .get("/api/tasks/abc")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(400);
  });
});

describe("update and delete", () => {
  it("updates the title and the brief", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7);

    const res = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ title: "New title", brief: "New brief" });

    expect(res.status).toBe(200);
    expect(res.body.title).toBe("New title");
    expect(res.body.brief).toBe("New brief");
  });

  it("gives 400 when the update body is empty", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7);

    const res = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it("gives 400 when a new release date is after the old due date", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7);

    const res = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        releaseAt: new Date(
          Date.now() + 30 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      });
    expect(res.status).toBe(400);
  });

  it("deletes a task that has no submissions", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7);

    const del = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(del.status).toBe(204);

    const after = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(after.status).toBe(404);
  });

  it("gives 409 when deleting a task that has submissions", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7);
    const intern = await createInternUser("sara@example.com", cohortId);
    await request(app)
      .post(`/api/my-tasks/${taskId}/submission`)
      .set("Authorization", `Bearer ${intern.token}`)
      .send({ links: ["https://github.com/example/repo"] });

    const res = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(409);
  });
});

describe("submissions of a task", () => {
  it("shows the admin who submitted, with name and email", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7);
    const intern = await createInternUser(
      "sara@example.com",
      cohortId,
      "MERN / MEAN Stack",
      "Sara Khan",
    );
    await request(app)
      .post(`/api/my-tasks/${taskId}/submission`)
      .set("Authorization", `Bearer ${intern.token}`)
      .send({ links: ["https://github.com/example/repo"], note: "Done" });

    const res = await request(app)
      .get(`/api/tasks/${taskId}/submissions`)
      .set("Authorization", `Bearer ${admin.token}`);

    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].note).toBe("Done");
    expect(res.body[0].intern.user.name).toBe("Sara Khan");
    expect(res.body[0].intern.user.email).toBe("sara@example.com");
    expect(res.body[0].intern.user.passwordHash).toBeUndefined();
  });

  it("gives 404 for a task that does not exist", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .get(`/api/tasks/${fakeId}/submissions`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
  });
});
