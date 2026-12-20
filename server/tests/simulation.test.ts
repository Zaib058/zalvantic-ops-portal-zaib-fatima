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
import { runScheduledJobs } from "../src/services/scheduler";
import { DAY, LATE_DAYS } from "../src/services/taskRules";
import { createCohort, createInternUser, createUserAndLogin } from "./helpers";

const WEB = "MERN / MEAN Stack";
const HOUR = 60 * 60 * 1000;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const goodReview = {
  scores: { correctness: 4, codeQuality: 4, completeness: 4, communication: 4 },
  decision: "approved" as const,
  feedback: "Good work, clean code and clear notes.",
};

type Result = {
  released: number;
  mailed: number;
  closed: number;
  reminded: number;
};
type Step = { at: number; run: () => Promise<void> };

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

describe("a simulated 8 week internship", () => {
  it("releases, closes and reviews every task, and ends with a certificate", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser(
      "intern@test.com",
      cohortId,
      WEB,
      "Aya",
    );
    const reviewer = await createUserAndLogin("reviewer@test.com", "reviewer");
    await User.updateOne({ _id: reviewer.id }, { domain: WEB });

    const start = Date.UTC(2027, 0, 4); // a Monday
    const steps: Step[] = [];
    const ticks: { kind: "release" | "close" | "reminder"; result: Result }[] =
      [];
    const taskIds: string[] = [];
    const releaseTickAt: number[] = [];
    const closeTickAt: number[] = [];
    let certificateAfterWeek7: unknown = "not checked";
    let lastReview: any = null;

    // a step that runs the scheduler as if it were this moment
    const tick = (
      kind: "release" | "close" | "reminder",
      at: number,
    ): Step => ({
      at,
      run: async () => {
        const result = await runScheduledJobs(new Date(at));
        ticks.push({ kind, result });
      },
    });

    for (let week = 1; week <= 8; week++) {
      const releaseAt = start + (week - 1) * 7 * DAY;
      const dueAt = releaseAt + 6 * DAY;
      const task = await Task.create({
        cohort: cohortId,
        domain: WEB,
        weekNumber: week,
        title: `Week ${week} task`,
        brief: "The task of the week",
        releaseAt: new Date(releaseAt),
        dueAt: new Date(dueAt),
      });
      taskIds.push(task.id);

      const late = week === 5; // this one is sent after the due date
      const submitAt = late ? dueAt + 12 * HOUR : releaseAt + 3 * DAY;
      const waits = week === 3; // this one waits two days for the reviewer
      const reviewAt = waits ? releaseAt + 5 * DAY : submitAt + HOUR;
      let submissionId = "";

      releaseTickAt.push(releaseAt + HOUR);
      closeTickAt.push(dueAt + LATE_DAYS * DAY + HOUR);

      steps.push(tick("release", releaseAt + HOUR));
      steps.push({
        at: submitAt,
        run: async () => {
          const s = await Submission.create({
            task: task._id,
            intern: intern.internId,
            links: ["https://github.com/demo/repo"],
            note: `My work for week ${week}`,
            late,
            submittedAt: new Date(submitAt),
          });
          submissionId = s.id;
        },
      });
      if (waits) steps.push(tick("reminder", submitAt + 2 * HOUR));
      steps.push({
        at: reviewAt,
        run: async () => {
          const res = await request(app)
            .post(`/api/reviews/submissions/${submissionId}`)
            .set(auth(reviewer.token))
            .send(goodReview);
          expect(res.status).toBe(201);
          if (week === 7) {
            certificateAfterWeek7 = await Certificate.findOne({
              intern: intern.internId,
            });
          }
          if (week === 8) lastReview = res.body;
        },
      });
      steps.push(tick("close", dueAt + LATE_DAYS * DAY + HOUR));
    }

    // the weeks happen in the order of the calendar
    steps.sort((a, b) => a.at - b.at);
    for (const step of steps) await step.run();

    // 1. every run of the scheduler did exactly what it should
    expect(ticks).toHaveLength(17); // 8 releases, 8 closes, 1 reminder
    for (const { kind, result } of ticks) {
      if (kind === "release")
        expect(result).toEqual({
          released: 1,
          mailed: 1,
          closed: 0,
          reminded: 0,
        });
      if (kind === "close")
        expect(result).toEqual({
          released: 0,
          mailed: 0,
          closed: 1,
          reminded: 0,
        });
      if (kind === "reminder") expect(result.reminded).toBe(1);
    }

    // 2. every task was released and closed once, at the right moment
    for (let i = 0; i < 8; i++) {
      const task = await Task.findById(taskIds[i]);
      expect(task?.releasedAt?.getTime()).toBe(releaseTickAt[i]);
      expect(task?.closedAt?.getTime()).toBe(closeTickAt[i]);
      expect(task!.releasedAt!.getTime()).toBeLessThan(task!.dueAt.getTime());
      expect(task!.closedAt!.getTime()).toBeGreaterThanOrEqual(
        task!.dueAt.getTime() + LATE_DAYS * DAY,
      );
    }

    // 3. only week 5 was late, and every task has exactly one review
    const lateOnes = await Submission.find({ late: true });
    expect(lateOnes.map((s) => String(s.task))).toEqual([taskIds[4]]);
    expect(await Review.countDocuments()).toBe(8);

    // 4. no certificate after week 7, one after week 8
    expect(certificateAfterWeek7).toBeNull();
    expect(lastReview.certificateIssued).toBe(true);

    // 5. the right mails were sent, and nothing else
    const subjects = outbox.map((m) => m.subject);
    for (let w = 1; w <= 8; w++) {
      expect(subjects).toContain(`Week ${w} is open: Week ${w} task`);
      expect(subjects).toContain(`Your week ${w} task was reviewed`);
    }
    expect(subjects).toContain("Your internship certificate is ready");
    expect(
      subjects.filter((s) => s.includes("waits for your review")),
    ).toHaveLength(1);
    expect(outbox).toHaveLength(18); // 8 + 8 + 1 certificate + 1 reminder

    // 6. the audit log has the whole story
    expect(
      await AuditLog.countDocuments({ action: "task.released", actor: null }),
    ).toBe(8);
    expect(
      await AuditLog.countDocuments({ action: "task.closed", actor: null }),
    ).toBe(8);
    expect(await AuditLog.countDocuments({ action: "review.created" })).toBe(8);
    expect(
      await AuditLog.countDocuments({ action: "certificate.issued" }),
    ).toBe(1);

    // 7. the intern has the certificate, and anyone can check it
    const mine = await request(app)
      .get("/api/certificates/mine")
      .set(auth(intern.token));
    expect(mine.body.approved).toBe(8);
    const verify = await request(app).get(
      `/api/verify/${mine.body.certificate.code}`,
    );
    expect(verify.status).toBe(200);
    expect(verify.body.holder).toBe("Aya");

    // 8. running the scheduler again later changes nothing
    const again = await runScheduledJobs(new Date(start + 70 * DAY));
    expect(again).toEqual({ released: 0, mailed: 0, closed: 0, reminded: 0 });
  }, 300000);
});
