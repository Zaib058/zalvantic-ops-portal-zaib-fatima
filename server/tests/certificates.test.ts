import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app";
import { User } from "../src/models/User";
import { Cohort } from "../src/models/Cohort";
import { Intern } from "../src/models/Intern";
import { Task } from "../src/models/Task";
import { Submission } from "../src/models/Submission";
import { Certificate } from "../src/models/Certificate";
import Review from "../src/models/Review";
import {
  REQUIRED_TASKS,
  generateCode,
  issueCertificateIfEligible,
} from "../src/services/certificateService";
import {
  createUserAndLogin,
  createCohort,
  createInternUser,
  createTask,
} from "./helpers";
import {
  buildCertificatePdf,
  buildVerifyUrl,
} from "../src/services/certificatePdf";

const WEB = "MERN / MEAN Stack";
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const goodReview = {
  scores: { correctness: 4, codeQuality: 4, completeness: 4, communication: 4 },
  decision: "approved" as const,
  feedback: "Good work, clean code and clear notes.",
};
// supertest does not keep a pdf as bytes unless we tell it to
const binary = (res: any, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer) => chunks.push(chunk));
  res.on("end", () => done(null, Buffer.concat(chunks)));
};

// makes the 8 tasks of a cohort and domain, once
async function makeTasks(cohortId: string) {
  const ids: string[] = [];
  for (let week = 1; week <= REQUIRED_TASKS; week++) {
    ids.push(await createTask(cohortId, -60 + week, -1, week, WEB));
  }
  return ids;
}

// an intern with a submission for every task, and a reviewer of the domain
async function seed(email: string, cohortId: string, taskIds: string[]) {
  const intern = await createInternUser(email, cohortId, WEB);
  const submissions: string[] = [];
  for (const task of taskIds) {
    const s = await Submission.create({
      task,
      intern: intern.internId,
      links: ["https://github.com/demo/repo"],
    });
    submissions.push(s.id);
  }
  return { intern, submissions };
}

async function makeReviewer() {
  const reviewer = await createUserAndLogin("reviewer@test.com", "reviewer");
  await User.updateOne({ _id: reviewer.id }, { domain: WEB });
  return reviewer;
}

// saves approved reviews straight in the database, for the first `count` submissions
async function approve(
  submissions: string[],
  count: number,
  reviewerId: string,
) {
  for (const submission of submissions.slice(0, count)) {
    await Review.create({ submission, reviewer: reviewerId, ...goodReview });
  }
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
});

afterEach(async () => {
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

describe("certificate codes", () => {
  it("are long, random and different every time", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateCode()));
    expect(codes.size).toBe(200);
    for (const code of codes) {
      expect(code.length).toBeGreaterThanOrEqual(32);
      expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(code).not.toMatch(/^\d+$/); // not a counting number
    }
  });
});

describe("issuing a certificate", () => {
  it("is not issued before the 8th approved task, and is issued by the 8th review", async () => {
    const cohortId = await createCohort();
    const tasks = await makeTasks(cohortId);
    const { intern, submissions } = await seed(
      "intern@test.com",
      cohortId,
      tasks,
    );
    const reviewer = await makeReviewer();

    await approve(submissions, 7, reviewer.id);

    const before = await request(app)
      .get("/api/certificates/mine")
      .set(auth(intern.token));
    expect(before.status).toBe(200);
    expect(before.body.approved).toBe(7);
    expect(before.body.required).toBe(8);
    expect(before.body.certificate).toBeNull();

    // the 8th review goes through the real route
    const last = await request(app)
      .post(`/api/reviews/submissions/${submissions[7]}`)
      .set(auth(reviewer.token))
      .send(goodReview);
    expect(last.status).toBe(201);
    expect(last.body.certificateIssued).toBe(true);

    const after = await request(app)
      .get("/api/certificates/mine")
      .set(auth(intern.token));
    expect(after.body.approved).toBe(8);
    expect(after.body.certificate.code.length).toBeGreaterThanOrEqual(32);
  });

  it("does not count a review that asks for changes", async () => {
    const cohortId = await createCohort();
    const tasks = await makeTasks(cohortId);
    const { intern, submissions } = await seed(
      "intern@test.com",
      cohortId,
      tasks,
    );
    const reviewer = await makeReviewer();

    await approve(submissions, 7, reviewer.id);

    const last = await request(app)
      .post(`/api/reviews/submissions/${submissions[7]}`)
      .set(auth(reviewer.token))
      .send({ ...goodReview, decision: "changes_requested" });
    expect(last.status).toBe(201);
    expect(last.body.certificateIssued).toBe(false);

    const mine = await request(app)
      .get("/api/certificates/mine")
      .set(auth(intern.token));
    expect(mine.body.approved).toBe(7);
    expect(mine.body.certificate).toBeNull();
  });

  it("is issued only once, and two interns get different codes", async () => {
    const cohortId = await createCohort();
    const tasks = await makeTasks(cohortId);
    const a = await seed("a@test.com", cohortId, tasks);
    const b = await seed("b@test.com", cohortId, tasks);
    const reviewer = await makeReviewer();

    await approve(a.submissions, 8, reviewer.id);
    await approve(b.submissions, 8, reviewer.id);

    const first = await issueCertificateIfEligible(a.intern.internId);
    const again = await issueCertificateIfEligible(a.intern.internId);
    const other = await issueCertificateIfEligible(b.intern.internId);

    expect(first.created).toBe(true);
    expect(again.created).toBe(false);
    expect(again.certificate?.code).toBe(first.certificate?.code);
    expect(other.certificate?.code).not.toBe(first.certificate?.code);
    expect(await Certificate.countDocuments()).toBe(2);
  });
});

describe("GET /api/certificates/mine", () => {
  it("only shows my own certificate, and only to interns", async () => {
    const cohortId = await createCohort();
    const tasks = await makeTasks(cohortId);
    const a = await seed("a@test.com", cohortId, tasks);
    const b = await seed("b@test.com", cohortId, tasks);
    const reviewer = await makeReviewer();

    await approve(a.submissions, 8, reviewer.id);
    await issueCertificateIfEligible(a.intern.internId);

    const mineA = await request(app)
      .get("/api/certificates/mine")
      .set(auth(a.intern.token));
    expect(mineA.body.certificate).not.toBeNull();

    // intern B has nothing, even though intern A has a certificate
    const mineB = await request(app)
      .get("/api/certificates/mine")
      .set(auth(b.intern.token));
    expect(mineB.body.approved).toBe(0);
    expect(mineB.body.certificate).toBeNull();

    const asReviewer = await request(app)
      .get("/api/certificates/mine")
      .set(auth(reviewer.token));
    expect(asReviewer.status).toBe(403);

    const noToken = await request(app).get("/api/certificates/mine");
    expect(noToken.status).toBe(401);
  });
});

describe("the certificate pdf", () => {
  it("the qr code address uses the client url and the code", () => {
    process.env.CLIENT_URL = "https://portal.example.com/";
    expect(buildVerifyUrl("abc_123-XYZ")).toBe(
      "https://portal.example.com/verify/abc_123-XYZ",
    );
    delete process.env.CLIENT_URL;
    expect(buildVerifyUrl("abc")).toBe("http://localhost:5173/verify/abc");
  });

  it("is a real pdf file", async () => {
    const pdf = await buildCertificatePdf({
      holder: "Test Holder",
      domain: WEB,
      issuedAt: new Date("2026-12-27"),
      code: generateCode(),
      verifyUrl: "http://localhost:5173/verify/test",
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  });

  it("an intern with a certificate can download it, others get an error", async () => {
    const cohortId = await createCohort();
    const tasks = await makeTasks(cohortId);
    const a = await seed("a@test.com", cohortId, tasks);
    const b = await seed("b@test.com", cohortId, tasks);
    const reviewer = await makeReviewer();

    await approve(a.submissions, 8, reviewer.id);
    await issueCertificateIfEligible(a.intern.internId);

    const ok = await request(app)
      .get("/api/certificates/mine/pdf")
      .set(auth(a.intern.token))
      .buffer(true)
      .parse(binary);
    expect(ok.status).toBe(200);
    expect(ok.headers["content-type"]).toContain("application/pdf");
    expect(ok.headers["content-disposition"]).toContain("attachment");
    expect(Buffer.from(ok.body).subarray(0, 5).toString()).toBe("%PDF-");

    // intern B has no certificate yet
    const none = await request(app)
      .get("/api/certificates/mine/pdf")
      .set(auth(b.intern.token));
    expect(none.status).toBe(404);

    const asReviewer = await request(app)
      .get("/api/certificates/mine/pdf")
      .set(auth(reviewer.token));
    expect(asReviewer.status).toBe(403);

    const noToken = await request(app).get("/api/certificates/mine/pdf");
    expect(noToken.status).toBe(401);
  });
});
