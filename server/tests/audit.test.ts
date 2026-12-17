import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app";
import { User } from "../src/models/User";
import { Cohort } from "../src/models/Cohort";
import { Intern } from "../src/models/Intern";
import { Task } from "../src/models/Task";
import { Submission } from "../src/models/Submission";
import { Certificate } from "../src/models/Certificate";
import { AuditLog } from "../src/models/AuditLog";
import Review from "../src/models/Review";
import { outbox } from "../src/services/mailService";
import { writeAudit } from "../src/services/auditService";
import { generateCode } from "../src/services/certificateService";
import { closeFinishedTasks, releaseDueTasks } from "../src/services/scheduler";
import {
  createCohort,
  createInternUser,
  createTask,
  createUserAndLogin,
} from "./helpers";

const WEB = "MERN / MEAN Stack";
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const goodReview = {
  scores: { correctness: 4, codeQuality: 4, completeness: 4, communication: 4 },
  decision: "approved" as const,
  feedback: "Good work, clean code and clear notes.",
};

async function makeReviewer() {
  const reviewer = await createUserAndLogin("reviewer@test.com", "reviewer");
  await User.updateOne({ _id: reviewer.id }, { domain: WEB });
  return reviewer;
}

// an intern with one released task and a submission, plus a reviewer
async function seedOne() {
  const cohortId = await createCohort();
  const intern = await createInternUser(
    "intern@test.com",
    cohortId,
    WEB,
    "Aya",
  );
  const taskId = await createTask(cohortId, -3, 4, 1, WEB);
  const submission = await Submission.create({
    task: taskId,
    intern: intern.internId,
    links: ["https://github.com/demo/repo"],
  });
  const reviewer = await makeReviewer();
  return { cohortId, intern, taskId, submission, reviewer };
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
});

beforeEach(() => {
  outbox.length = 0;
});

afterEach(async () => {
  await AuditLog.deleteMany({});
  await Certificate.deleteMany({});
  await Review.deleteMany({});
  await Submission.deleteMany({});
  await Task.deleteMany({});
  await Intern.deleteMany({});
  await Cohort.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("the audit log", () => {
  it("saves an entry, and leaves out anything that sounds like a secret", async () => {
    await writeAudit({
      action: "test.action",
      targetType: "Thing",
      targetId: "123",
      details: {
        week: 3,
        password: "hunter2",
        accessToken: "abc",
        note: "x".repeat(500),
      },
    });

    const entry = await AuditLog.findOne({ action: "test.action" }).lean();
    expect(entry).not.toBeNull();
    expect(entry?.actor).toBeNull();
    const details = entry?.details as Record<string, unknown>;
    expect(details.week).toBe(3);
    expect(details.password).toBeUndefined();
    expect(details.accessToken).toBeUndefined();
    expect((details.note as string).length).toBe(200);
  });

  it("never throws, even when the entry can't be saved", async () => {
    // "not-an-id" is not a valid user id, so the database refuses it
    await expect(
      writeAudit({ action: "bad.entry", actor: "not-an-id" }),
    ).resolves.toBeUndefined();

    expect(await AuditLog.countDocuments()).toBe(0);
  });
});

describe("mail and audit after a review", () => {
  it("tells the intern and writes the audit entry", async () => {
    const s = await seedOne();

    const res = await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewer.token))
      .send(goodReview);
    expect(res.status).toBe(201);

    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("intern@test.com");
    expect(outbox[0].subject).toBe("Your week 1 task was reviewed");
    expect(outbox[0].text).toContain("approved");

    const entry = await AuditLog.findOne({ action: "review.created" }).lean();
    expect(String(entry?.actor)).toBe(s.reviewer.id);
    expect(entry?.targetId).toBe(s.submission.id);
    expect(entry?.ip).toBeTruthy();
    expect((entry?.details as any).decision).toBe("approved");
  });

  it("says when changes are requested, and makes no certificate", async () => {
    const s = await seedOne();

    await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewer.token))
      .send({ ...goodReview, decision: "changes_requested" });

    expect(outbox).toHaveLength(1);
    expect(outbox[0].text).toContain("request for changes");
    expect(
      await AuditLog.countDocuments({ action: "certificate.issued" }),
    ).toBe(0);
  });

  it("the 8th approved task sends a second mail with the certificate, and is logged", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser(
      "intern@test.com",
      cohortId,
      WEB,
      "Aya",
    );
    const reviewer = await makeReviewer();

    const submissions: string[] = [];
    for (let week = 1; week <= 8; week++) {
      const taskId = await createTask(cohortId, -60 + week, -1, week, WEB);
      const s = await Submission.create({
        task: taskId,
        intern: intern.internId,
        links: ["https://github.com/demo/repo"],
      });
      submissions.push(s.id);
    }
    for (const submission of submissions.slice(0, 7)) {
      await Review.create({ submission, reviewer: reviewer.id, ...goodReview });
    }

    const res = await request(app)
      .post(`/api/reviews/submissions/${submissions[7]}`)
      .set(auth(reviewer.token))
      .send(goodReview);
    expect(res.body.certificateIssued).toBe(true);

    expect(outbox).toHaveLength(2);
    expect(outbox[0].subject).toBe("Your week 8 task was reviewed");
    expect(outbox[1].subject).toBe("Your internship certificate is ready");
    expect(outbox[1].text).toContain("/verify/");
    expect(
      await AuditLog.countDocuments({ action: "certificate.issued" }),
    ).toBe(1);
  });
});

describe("other things that are logged", () => {
  it("logs a certificate download", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser(
      "intern@test.com",
      cohortId,
      WEB,
      "Aya",
    );
    await Certificate.create({ intern: intern.internId, code: generateCode() });

    const res = await request(app)
      .get("/api/certificates/mine/pdf")
      .set(auth(intern.token));
    expect(res.status).toBe(200);

    const entry = await AuditLog.findOne({
      action: "certificate.downloaded",
    }).lean();
    expect(String(entry?.actor)).toBe(intern.userId);
  });

  it("logs when an admin makes someone a reviewer", async () => {
    const admin = await createUserAndLogin("admin@test.com", "admin");
    const target = await createUserAndLogin("new@test.com", "intern");

    const res = await request(app)
      .patch(`/api/reviews/reviewers/${target.id}`)
      .set(auth(admin.token))
      .send({ domain: WEB });
    expect(res.status).toBe(200);

    const entry = await AuditLog.findOne({ action: "reviewer.set" }).lean();
    expect(String(entry?.actor)).toBe(admin.id);
    expect(entry?.targetId).toBe(target.id);
    expect((entry?.details as any).domain).toBe(WEB);
  });

  it("logs what the scheduler does, with no actor because the system did it", async () => {
    const cohortId = await createCohort();
    await createInternUser("intern@test.com", cohortId, WEB);
    await createTask(cohortId, -1, 5, 1, WEB); // will be released
    await createTask(cohortId, -20, -10, 2, WEB); // will be released and closed

    await releaseDueTasks(new Date());
    await closeFinishedTasks(new Date());

    expect(
      await AuditLog.countDocuments({ action: "task.released", actor: null }),
    ).toBe(2);
    expect(
      await AuditLog.countDocuments({ action: "task.closed", actor: null }),
    ).toBe(1);
  });
});
