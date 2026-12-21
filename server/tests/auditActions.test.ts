import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app";
import { User } from "../src/models/User";
import { Cohort } from "../src/models/Cohort";
import { Intern } from "../src/models/Intern";
import { Task } from "../src/models/Task";
import { AuditLog } from "../src/models/AuditLog";
import { createCohort, createUserAndLogin } from "./helpers";

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const DOMAIN = "MERN / MEAN Stack";

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
});

afterEach(async () => {
  await AuditLog.deleteMany({});
  await Task.deleteMany({});
  await Intern.deleteMany({});
  await Cohort.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
});

const find = (action: string) => AuditLog.findOne({ action }).lean();

describe("logging in and registering", () => {
  it("logs a new account and a login", async () => {
    const reg = await request(app)
      .post("/api/auth/register")
      .send({ name: "Aya", email: "aya@test.com", password: "password123" });
    expect(reg.status).toBe(201);

    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "aya@test.com", password: "password123" });
    expect(login.status).toBe(200);

    expect(String((await find("auth.register"))?.actor)).toBe(reg.body.id);
    expect(String((await find("auth.login"))?.actor)).toBe(reg.body.id);
  });

  it("logs a failed login with the address, and never with the password", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Aya", email: "aya@test.com", password: "password123" });

    await request(app)
      .post("/api/auth/login")
      .send({ email: "aya@test.com", password: "the-wrong-password" });
    await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@test.com", password: "the-wrong-password" });

    const failed = await AuditLog.find({ action: "auth.login.failed" }).lean();
    expect(failed).toHaveLength(2);
    expect(failed.map((f: any) => f.details.email).sort()).toEqual([
      "aya@test.com",
      "nobody@test.com",
    ]);
    expect(JSON.stringify(failed)).not.toContain("the-wrong-password");

    // an address that does not exist has no actor
    expect(failed.filter((f: any) => f.actor === null)).toHaveLength(1);
  });
});

describe("what an admin changes", () => {
  it("logs cohorts being created, changed and deleted", async () => {
    const admin = await createUserAndLogin("admin@test.com", "admin");

    const created = await request(app)
      .post("/api/cohorts")
      .set(auth(admin.token))
      .send({
        name: "Audit batch",
        startDate: "2026-11-02",
        domains: [DOMAIN],
      });
    expect(created.status).toBe(201);
    const id = created.body._id ?? created.body.id;

    const updated = await request(app)
      .patch(`/api/cohorts/${id}`)
      .set(auth(admin.token))
      .send({ name: "Audit batch 2" });
    expect(updated.status).toBe(200);

    const deleted = await request(app)
      .delete(`/api/cohorts/${id}`)
      .set(auth(admin.token));
    expect(deleted.status).toBe(204);

    expect(String((await find("cohort.created"))?.actor)).toBe(admin.id);
    expect((await find("cohort.updated"))?.targetId).toBe(id);
    expect((await find("cohort.deleted"))?.targetId).toBe(id);
  });

  it("logs interns and tasks being created and deleted", async () => {
    const admin = await createUserAndLogin("admin@test.com", "admin");
    const cohortId = await createCohort();
    const user = await createUserAndLogin("intern@test.com", "intern");

    const intern = await request(app)
      .post("/api/interns")
      .set(auth(admin.token))
      .send({ userId: user.id, cohortId, domain: DOMAIN });
    expect(intern.status).toBe(201);

    const task = await request(app)
      .post("/api/tasks")
      .set(auth(admin.token))
      .send({
        cohortId,
        domain: DOMAIN,
        weekNumber: 1,
        title: "Audit task",
        brief: "Build the login page",
        releaseAt: "2026-12-01T00:00:00Z",
        dueAt: "2026-12-07T00:00:00Z",
      });
    expect(task.status).toBe(201);

    await request(app)
      .delete(`/api/tasks/${task.body._id ?? task.body.id}`)
      .set(auth(admin.token));
    await request(app)
      .delete(`/api/interns/${intern.body._id ?? intern.body.id}`)
      .set(auth(admin.token));

    expect(await AuditLog.countDocuments({ action: "intern.created" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "task.created" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "task.deleted" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "intern.deleted" })).toBe(1);
  });

  it("logs a csv import with the numbers, not the people", async () => {
    const admin = await createUserAndLogin("admin@test.com", "admin");
    const cohortId = await createCohort();
    const csv = [
      "name,email,password,domain",
      `Ann One,ann@example.com,password123,${DOMAIN}`,
      `Bob Two,bob@example.com,password123,${DOMAIN}`,
      `Cat Three,not-an-email,password123,${DOMAIN}`,
    ].join("\n");

    const res = await request(app)
      .post("/api/interns/import")
      .set(auth(admin.token))
      .field("cohortId", cohortId)
      .attach("file", Buffer.from(csv), "interns.csv");
    expect(res.status).toBe(200);

    const entry: any = await find("import.interns");
    expect(entry.details).toEqual({ total: 3, imported: 2, failed: 1 });
    expect(JSON.stringify(entry)).not.toContain("ann@example.com");
  });
});
