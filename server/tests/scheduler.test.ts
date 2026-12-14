import mongoose from "mongoose";
import { User } from "../src/models/User";
import { Cohort } from "../src/models/Cohort";
import { Intern } from "../src/models/Intern";
import { Task } from "../src/models/Task";
import { Submission } from "../src/models/Submission";
import Review from "../src/models/Review";
import { outbox } from "../src/services/mailService";
import {
  closeFinishedTasks,
  releaseDueTasks,
  remindReviewers,
  runScheduledJobs,
} from "../src/services/scheduler";
import {
  createCohort,
  createInternUser,
  createTask,
  createUserAndLogin,
} from "./helpers";

const WEB = "MERN / MEAN Stack";
const UX = "UI / UX Design";
const HOUR = 60 * 60 * 1000;

async function makeReviewer(email: string, domain: string) {
  const reviewer = await createUserAndLogin(email, "reviewer");
  await User.updateOne({ _id: reviewer.id }, { domain });
  return reviewer;
}

async function submit(taskId: string, internId: string) {
  return Submission.create({
    task: taskId,
    intern: internId,
    links: ["https://github.com/demo/repo"],
  });
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
});

beforeEach(() => {
  outbox.length = 0;
});

afterEach(async () => {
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

describe("releasing tasks", () => {
  it("releases a due task once and mails the interns of its cohort and domain", async () => {
    const cohortId = await createCohort();
    await createInternUser("a@test.com", cohortId, WEB, "Aya");
    await createInternUser("b@test.com", cohortId, WEB, "Bo");
    await createInternUser("ux@test.com", cohortId, UX, "Uma");
    const taskId = await createTask(cohortId, -1, 5, 1, WEB);

    const first = await releaseDueTasks(new Date());

    expect(first).toEqual({ released: 1, mailed: 2 });
    expect((await Task.findById(taskId))?.releasedAt).not.toBeNull();
    expect(outbox.map((m) => m.to).sort()).toEqual([
      "a@test.com",
      "b@test.com",
    ]);

    // running it again changes nothing and sends nothing
    const second = await releaseDueTasks(new Date());
    expect(second).toEqual({ released: 0, mailed: 0 });
    expect(outbox).toHaveLength(2);
  });

  it("leaves a task alone before its release time", async () => {
    const cohortId = await createCohort();
    await createInternUser("a@test.com", cohortId, WEB);
    const taskId = await createTask(cohortId, 2, 8, 1, WEB);

    const result = await releaseDueTasks(new Date());

    expect(result).toEqual({ released: 0, mailed: 0 });
    expect((await Task.findById(taskId))?.releasedAt).toBeNull();
    expect(outbox).toHaveLength(0);
  });

  it("marks a very old task as released without mailing anybody", async () => {
    const cohortId = await createCohort();
    await createInternUser("a@test.com", cohortId, WEB);
    await createTask(cohortId, -30, -20, 1, WEB);

    const result = await releaseDueTasks(new Date());

    expect(result).toEqual({ released: 1, mailed: 0 });
    expect(outbox).toHaveLength(0);
  });

  it("does not mail an intern who dropped out", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("a@test.com", cohortId, WEB);
    await Intern.updateOne({ _id: intern.internId }, { status: "dropped" });
    await createTask(cohortId, -1, 5, 1, WEB);

    const result = await releaseDueTasks(new Date());

    expect(result).toEqual({ released: 1, mailed: 0 });
  });
});

describe("closing tasks", () => {
  it("closes a task only after its late days are over, and only once", async () => {
    const cohortId = await createCohort();
    const over = await createTask(cohortId, -20, -4, 1, WEB); // due 4 days ago
    const late = await createTask(cohortId, -10, -2, 2, WEB); // due 2 days ago, still takes late work
    const open = await createTask(cohortId, -5, 1, 3, WEB); // due tomorrow

    const first = await closeFinishedTasks(new Date());

    expect(first).toEqual({ closed: 1 });
    expect((await Task.findById(over))?.closedAt).not.toBeNull();
    expect((await Task.findById(late))?.closedAt).toBeNull();
    expect((await Task.findById(open))?.closedAt).toBeNull();

    expect(await closeFinishedTasks(new Date())).toEqual({ closed: 0 });
  });
});

describe("reminding reviewers", () => {
  it("mails a reviewer who has work waiting, once a day at most", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("a@test.com", cohortId, WEB);
    const t1 = await createTask(cohortId, -10, -4, 1, WEB);
    const t2 = await createTask(cohortId, -5, 1, 2, WEB);
    await submit(t1, intern.internId);
    await submit(t2, intern.internId);
    await makeReviewer("web@test.com", WEB);
    await makeReviewer("ux@test.com", UX); // nothing waits in this domain

    const now = new Date();
    expect(await remindReviewers(now)).toEqual({ reminded: 1 });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("web@test.com");
    expect(outbox[0].subject).toBe("2 submissions wait for your review");

    // the same day: no second mail
    expect(await remindReviewers(new Date(now.getTime() + 2 * HOUR))).toEqual({
      reminded: 0,
    });

    // the next day: a new reminder
    expect(await remindReviewers(new Date(now.getTime() + 25 * HOUR))).toEqual({
      reminded: 1,
    });
    expect(outbox).toHaveLength(2);
  });

  it("does not count a submission that already has a review", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("a@test.com", cohortId, WEB);
    const task = await createTask(cohortId, -5, 1, 1, WEB);
    const submission = await submit(task, intern.internId);
    const reviewer = await makeReviewer("web@test.com", WEB);
    await Review.create({
      submission: submission._id,
      reviewer: reviewer.id,
      scores: {
        correctness: 4,
        codeQuality: 4,
        completeness: 4,
        communication: 4,
      },
      decision: "approved",
      feedback: "Good work, clean and complete.",
    });

    expect(await remindReviewers(new Date())).toEqual({ reminded: 0 });
    expect(outbox).toHaveLength(0);
  });
});

describe("running all the steps", () => {
  it("releases, closes and reminds in one run", async () => {
    const cohortId = await createCohort();
    const intern = await createInternUser("a@test.com", cohortId, WEB);
    await makeReviewer("web@test.com", WEB);

    await createTask(cohortId, -1, 5, 1, WEB); // will be released
    const old = await createTask(cohortId, -20, -10, 2, WEB); // will be closed
    await Task.updateOne({ _id: old }, { releasedAt: new Date() });
    await submit(old, intern.internId); // waits for the reviewer

    const result = await runScheduledJobs(new Date());

    expect(result).toEqual({ released: 1, mailed: 1, closed: 1, reminded: 1 });
  });
});
