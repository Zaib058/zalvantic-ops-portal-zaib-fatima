import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app";
import { User } from "../src/models/User";
import { AuditLog } from "../src/models/AuditLog";
import { createUserAndLogin } from "./helpers";

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const DAY = 24 * 60 * 60 * 1000;

// registering and logging in are written in the audit log too, so the log
// is emptied after the users exist and each test starts with only its own entries
async function adminWithEmptyLog(email: string, name?: string) {
  const admin = await createUserAndLogin(email, "admin", name);
  await AuditLog.deleteMany({});
  return admin;
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
});

afterEach(async () => {
  await AuditLog.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("who can read the audit log", () => {
  it("only an admin, nobody else", async () => {
    const intern = await createUserAndLogin("intern@test.com", "intern");
    const reviewer = await createUserAndLogin("reviewer@test.com", "reviewer");

    for (const who of [intern, reviewer]) {
      const list = await request(app).get("/api/audit").set(auth(who.token));
      expect(list.status).toBe(403);
      const actions = await request(app)
        .get("/api/audit/actions")
        .set(auth(who.token));
      expect(actions.status).toBe(403);
    }

    expect((await request(app).get("/api/audit")).status).toBe(401);
  });

  it("there is no route that changes or deletes an entry", async () => {
    const admin = await adminWithEmptyLog("admin@test.com");
    const entry = await AuditLog.create({ action: "test.action" });

    for (const method of ["post", "put", "patch", "delete"] as const) {
      const res = await request(app)
        [method](`/api/audit/${entry.id}`)
        .set(auth(admin.token));
      expect(res.status).toBe(404);
    }
    expect(await AuditLog.countDocuments()).toBe(1);
  });
});

describe("reading the audit log", () => {
  it("shows the newest first, with the name of who did it", async () => {
    const admin = await adminWithEmptyLog("admin@test.com", "Ada Admin");
    await AuditLog.create({
      action: "old.thing",
      actor: admin.id,
      createdAt: new Date(Date.now() - 3 * DAY),
    });
    await AuditLog.create({
      action: "new.thing",
      actor: admin.id,
      createdAt: new Date(Date.now() - 1 * DAY),
    });
    await AuditLog.create({
      action: "system.thing",
      createdAt: new Date(Date.now() - 2 * DAY),
    });

    const res = await request(app).get("/api/audit").set(auth(admin.token));

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.items.map((i: any) => i.action)).toEqual([
      "new.thing",
      "system.thing",
      "old.thing",
    ]);
    expect(res.body.items[0].actor.name).toBe("Ada Admin");
    expect(res.body.items[1].actor).toBeNull(); // the system itself
  });

  it("never sends a password hash", async () => {
    const admin = await adminWithEmptyLog("admin@test.com");
    await AuditLog.create({ action: "test.action", actor: admin.id });

    const res = await request(app).get("/api/audit").set(auth(admin.token));

    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("filters by the start of the action, and by who did it", async () => {
    const a = await createUserAndLogin("a@test.com", "admin");
    const b = await createUserAndLogin("b@test.com", "admin");
    await AuditLog.deleteMany({});
    await AuditLog.create({ action: "review.created", actor: a.id });
    await AuditLog.create({ action: "review.other", actor: b.id });
    await AuditLog.create({ action: "task.released" });

    const byAction = await request(app)
      .get("/api/audit?action=review")
      .set(auth(a.token));
    expect(byAction.body.total).toBe(2);

    const byActor = await request(app)
      .get(`/api/audit?actor=${b.id}`)
      .set(auth(a.token));
    expect(byActor.body.total).toBe(1);
    expect(byActor.body.items[0].action).toBe("review.other");
  });

  it("treats the filter as plain text, not as a pattern", async () => {
    const admin = await adminWithEmptyLog("admin@test.com");
    await AuditLog.create({ action: "task.released" });

    const res = await request(app)
      .get("/api/audit?action=.*")
      .set(auth(admin.token));

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it("pages through the entries", async () => {
    const admin = await adminWithEmptyLog("admin@test.com");
    await AuditLog.insertMany(
      Array.from({ length: 25 }, (_, i) => ({
        action: "bulk.thing",
        createdAt: new Date(Date.now() - i * 1000),
      })),
    );

    const page2 = await request(app)
      .get("/api/audit?limit=10&page=2")
      .set(auth(admin.token));

    expect(page2.body.items).toHaveLength(10);
    expect(page2.body.total).toBe(25);
    expect(page2.body.pages).toBe(3);
    const page3 = await request(app)
      .get("/api/audit?limit=10&page=3")
      .set(auth(admin.token));
    expect(page3.body.items).toHaveLength(5);
  });

  it("refuses a bad query", async () => {
    const admin = await adminWithEmptyLog("admin@test.com");

    expect(
      (await request(app).get("/api/audit?limit=1000").set(auth(admin.token)))
        .status,
    ).toBe(400);
    expect(
      (await request(app).get("/api/audit?page=0").set(auth(admin.token)))
        .status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .get("/api/audit?actor=not-an-id")
          .set(auth(admin.token))
      ).status,
    ).toBe(400);
  });

  it("lists the names of the actions that exist, in order", async () => {
    const admin = await adminWithEmptyLog("admin@test.com");
    await AuditLog.create({ action: "task.released" });
    await AuditLog.create({ action: "auth.login" });
    await AuditLog.create({ action: "task.released" });

    const res = await request(app)
      .get("/api/audit/actions")
      .set(auth(admin.token));

    expect(res.body.actions).toEqual(["auth.login", "task.released"]);
  });
});
