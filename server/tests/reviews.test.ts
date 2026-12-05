import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app";
import { User } from "../src/models/User";
import { Cohort } from "../src/models/Cohort";
import { Intern } from "../src/models/Intern";
import { Task } from "../src/models/Task";
import { Submission } from "../src/models/Submission";
import Review from "../src/models/Review";
import {
  createUserAndLogin,
  createCohort,
  createInternUser,
  createTask,
} from "./helpers";

const WEB = "MERN / MEAN Stack";
const UX = "UI / UX Design";

const body = {
  scores: { correctness: 4, codeQuality: 4, completeness: 5, communication: 3 },
  decision: "approved",
  feedback: "Nice work, clean structure and tests.",
};

// an intern with a released task and a submission, plus reviewers for two domains
async function seed() {
  const cohortId = await createCohort();
  const intern = await createInternUser("intern@test.com", cohortId, WEB);
  const other = await createInternUser("other@test.com", cohortId, WEB);
  const taskId = await createTask(cohortId, -2, 5, 1, WEB);
  const submission = await Submission.create({
    task: taskId,
    intern: intern.internId,
    links: ["https://github.com/x/y"],
    note: "done",
  });

  const reviewerWeb = await createUserAndLogin("web@test.com", "reviewer");
  await User.updateOne({ _id: reviewerWeb.id }, { domain: WEB });
  const reviewerUx = await createUserAndLogin("ux@test.com", "reviewer");
  await User.updateOne({ _id: reviewerUx.id }, { domain: UX });
  const admin = await createUserAndLogin("admin@test.com", "admin");

  return { intern, other, reviewerWeb, reviewerUx, admin, submission };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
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

describe("reviews", () => {
  it("a reviewer sees the queue, reviews, and the intern then sees the feedback", async () => {
    const s = await seed();

    const queue = await request(app)
      .get("/api/reviews/queue")
      .set(auth(s.reviewerWeb.token));
    expect(queue.status).toBe(200);
    expect(queue.body.items).toHaveLength(1);

    const post = await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewerWeb.token))
      .send(body);
    expect(post.status).toBe(201);

    const after = await request(app)
      .get("/api/reviews/queue")
      .set(auth(s.reviewerWeb.token));
    expect(after.body.items).toHaveLength(0);

    const timeline = await request(app)
      .get("/api/reviews/timeline")
      .set(auth(s.intern.token));
    expect(timeline.status).toBe(200);
    expect(timeline.body.items[0].status).toBe("approved");
    expect(timeline.body.items[0].review.feedback).toBe(body.feedback);
  });

  it("an intern cannot review or open the queue (403)", async () => {
    const s = await seed();
    const post = await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.intern.token))
      .send(body);
    expect(post.status).toBe(403);

    const queue = await request(app)
      .get("/api/reviews/queue")
      .set(auth(s.intern.token));
    expect(queue.status).toBe(403);
  });

  it("a reviewer from another domain cannot review it (403)", async () => {
    const s = await seed();
    const post = await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewerUx.token))
      .send(body);
    expect(post.status).toBe(403);

    const queue = await request(app)
      .get("/api/reviews/queue")
      .set(auth(s.reviewerUx.token));
    expect(queue.body.items).toHaveLength(0);
  });

  it("an admin can review any domain", async () => {
    const s = await seed();
    const post = await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.admin.token))
      .send(body);
    expect(post.status).toBe(201);
  });

  it("rejects bad scores (400) and a second review (409)", async () => {
    const s = await seed();
    const bad = await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewerWeb.token))
      .send({ ...body, scores: { ...body.scores, correctness: 9 } });
    expect(bad.status).toBe(400);

    await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewerWeb.token))
      .send(body);
    const again = await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewerWeb.token))
      .send(body);
    expect(again.status).toBe(409);
  });

  it("an intern only sees their own timeline, and no token gives 401", async () => {
    const s = await seed();
    await request(app)
      .post(`/api/reviews/submissions/${s.submission.id}`)
      .set(auth(s.reviewerWeb.token))
      .send(body);

    // the other intern has not submitted, so no submission and no review
    const other = await request(app)
      .get("/api/reviews/timeline")
      .set(auth(s.other.token));
    expect(other.body.items[0].submission).toBeNull();
    expect(other.body.items[0].review).toBeNull();

    const none = await request(app).get("/api/reviews/timeline");
    expect(none.status).toBe(401);
  });

  it("only an admin can make someone a reviewer", async () => {
    const s = await seed();
    const target = await createUserAndLogin("new@test.com", "intern");

    const asIntern = await request(app)
      .patch(`/api/reviews/reviewers/${target.id}`)
      .set(auth(s.intern.token))
      .send({ domain: WEB });
    expect(asIntern.status).toBe(403);

    const asAdmin = await request(app)
      .patch(`/api/reviews/reviewers/${target.id}`)
      .set(auth(s.admin.token))
      .send({ domain: WEB });
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.role).toBe("reviewer");
    expect(asAdmin.body.domain).toBe(WEB);
  });
});
