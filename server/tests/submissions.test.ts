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

const goodBody = { links: ["https://github.com/example/repo"], note: "Done" };

// sends a submission for a task as the given intern
function submit(token: string, taskId: string, body: object = goodBody) {
  return request(app)
    .post(`/api/my-tasks/${taskId}/submission`)
    .set("Authorization", `Bearer ${token}`)
    .send(body);
}

describe("my tasks", () => {
  it("lists the released tasks of my cohort and domain, with a status", async () => {
    const cohortId = await createCohort();
    const other = await Cohort.create({
      name: "Batch 2027-28",
      startDate: new Date("2027-05-01"),
      domains: ["MERN / MEAN Stack"],
    });
    const intern = await createInternUser("sara@example.com", cohortId);

    await createTask(cohortId, -20, -10, 1); // closed
    await createTask(cohortId, -10, -1, 2); // late
    await createTask(cohortId, -1, 7, 4); // open
    await createTask(cohortId, 7, 14, 6); // not released yet
    await createTask(cohortId, -1, 7, 4, "UI / UX Design"); // another domain
    await createTask(other.id, -1, 7, 4); // another cohort

    const res = await request(app)
      .get("/api/my-tasks")
      .set("Authorization", `Bearer ${intern.token}`);

    expect(res.status).toBe(200);
    expect(res.body.map((t: { weekNumber: number }) => t.weekNumber)).toEqual([
      1, 2, 4,
    ]);
    expect(res.body.map((t: { status: string }) => t.status)).toEqual([
      "closed",
      "late",
      "open",
    ]);
  });

  it("shows my submission on the task", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, -1, 7, 4);
    await submit(intern.token, taskId);

    const res = await request(app)
      .get("/api/my-tasks")
      .set("Authorization", `Bearer ${intern.token}`);

    expect(res.body[0].submission.links).toEqual([
      "https://github.com/example/repo",
    ]);
    expect(res.body[0].submission.note).toBe("Done");
  });

  it("does not show the submission of another intern", async () => {
    const cohortId = await createCohort();
    const sara = await createInternUser("sara@example.com", cohortId);
    const bilal = await createInternUser("bilal@example.com", cohortId);
    const taskId = await createTask(cohortId, -1, 7, 4);
    await submit(sara.token, taskId);

    const res = await request(app)
      .get("/api/my-tasks")
      .set("Authorization", `Bearer ${bilal.token}`);

    expect(res.body[0].submission).toBeNull();
  });

  it("gives 403 to a user who is not an intern", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const res = await request(app)
      .get("/api/my-tasks")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
  });

  it("gives 401 without a token", async () => {
    const res = await request(app).get("/api/my-tasks");
    expect(res.status).toBe(401);
  });
});

describe("submitting", () => {
  it("lets an intern submit to the current task (201)", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, -1, 7, 4);

    const res = await submit(intern.token, taskId);

    expect(res.status).toBe(201);
    expect(res.body.late).toBe(false);
    expect(await Submission.countDocuments()).toBe(1);
  });

  it("does not let an intern submit to a future task (403)", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, 7, 14, 6);

    const res = await submit(intern.token, taskId);

    expect(res.status).toBe(403);
    expect(res.body.message).toContain("not been released");
    expect(await Submission.countDocuments()).toBe(0);
  });

  it("replaces the first submission when the intern sends again", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, -1, 7, 4);
    await submit(intern.token, taskId);

    const res = await submit(intern.token, taskId, {
      links: ["https://example.com/second"],
      note: "Second try",
    });

    expect(res.status).toBe(200);
    expect(res.body.note).toBe("Second try");
    expect(await Submission.countDocuments()).toBe(1);
  });

  it("takes a submission after the due date and marks it late", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, -10, -1, 2);

    const res = await submit(intern.token, taskId);

    expect(res.status).toBe(201);
    expect(res.body.late).toBe(true);
  });

  it("refuses a submission after the extra days (403)", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, -20, -10, 1);

    const res = await submit(intern.token, taskId);

    expect(res.status).toBe(403);
    expect(res.body.message).toContain("deadline");
    expect(await Submission.countDocuments()).toBe(0);
  });

  it("gives 404 for a task of another domain, another cohort or one that does not exist", async () => {
    const cohortId = await createCohort();
    const other = await Cohort.create({
      name: "Batch 2027-28",
      startDate: new Date("2027-05-01"),
      domains: ["MERN / MEAN Stack"],
    });
    const intern = await createInternUser("sara@example.com", cohortId);
    const otherDomain = await createTask(cohortId, -1, 7, 4, "UI / UX Design");
    const otherCohort = await createTask(other.id, -1, 7, 4);

    expect((await submit(intern.token, otherDomain)).status).toBe(404);
    expect((await submit(intern.token, otherCohort)).status).toBe(404);
    expect(
      (await submit(intern.token, new mongoose.Types.ObjectId().toString()))
        .status,
    ).toBe(404);
  });

  const badBodies: [string, object][] = [
    ["no links", { links: [] }],
    [
      "more than 5 links",
      {
        links: [
          "https://a.com",
          "https://b.com",
          "https://c.com",
          "https://d.com",
          "https://e.com",
          "https://f.com",
        ],
      },
    ],
    ["an ftp link", { links: ["ftp://files.com/x"] }],
    ["a javascript link", { links: ["javascript:alert(1)"] }],
    ["text that is not a link", { links: ["not a link"] }],
    [
      "a note that is too long",
      { links: ["https://a.com"], note: "x".repeat(1001) },
    ],
  ];

  it.each(badBodies)("gives 400 for %s", async (_name, body) => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, -1, 7, 4);

    const res = await submit(intern.token, taskId, body);
    expect(res.status).toBe(400);
  });

  it("gives 400 for an invalid task id", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const res = await submit(intern.token, "abc");
    expect(res.status).toBe(400);
  });

  it("does not need a note", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("sara@example.com", cohortId);
    const taskId = await createTask(cohortId, -1, 7, 4);

    const res = await submit(intern.token, taskId, {
      links: ["https://github.com/example/repo"],
    });

    expect(res.status).toBe(201);
    expect(res.body.note).toBe("");
  });

  it("gives 403 to a user who is not an intern", async () => {
    const admin = await createUserAndLogin("admin@example.com", "admin");
    const cohortId = await createCohort();
    const taskId = await createTask(cohortId, -1, 7, 4);

    const res = await submit(admin.token, taskId);
    expect(res.status).toBe(403);
  });

  it("gives 401 without a token", async () => {
    const res = await request(app)
      .post(
        `/api/my-tasks/${new mongoose.Types.ObjectId().toString()}/submission`,
      )
      .send(goodBody);
    expect(res.status).toBe(401);
  });
});
