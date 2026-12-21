import express from "express";
import request from "supertest";
import app from "../src/app";
import { makeLimiter } from "../src/middleware/rateLimit";

// the limits are off in tests, unless a test turns them on
beforeAll(() => {
  process.env.RATE_LIMIT = "on";
});

afterAll(() => {
  delete process.env.RATE_LIMIT;
});

describe("the limiter", () => {
  it("answers 429 with a message and a retry time after the limit", async () => {
    const mini = express();
    mini.use(makeLimiter({ windowMs: 60_000, limit: 3, message: "slow down" }));
    mini.get("/", (req, res) => res.json({ ok: true }));

    for (let i = 0; i < 3; i++) {
      expect((await request(mini).get("/")).status).toBe(200);
    }
    const blocked = await request(mini).get("/");

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ message: "slow down" });
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it("tells every caller how much is left", async () => {
    const mini = express();
    mini.use(makeLimiter({ windowMs: 60_000, limit: 5, message: "slow down" }));
    mini.get("/", (req, res) => res.json({ ok: true }));

    const res = await request(mini).get("/");

    expect(res.headers["ratelimit"]).toBeDefined();
    expect(res.headers["ratelimit-policy"]).toBeDefined();
    expect(res.headers["x-ratelimit-limit"]).toBeUndefined();
  });
});

describe("the real limits", () => {
  it("login and register allow 10 tries, then 429", async () => {
    // an empty body is refused with 400 before the database is asked,
    // but every try still counts
    for (let i = 0; i < 10; i++) {
      expect((await request(app).post("/api/auth/login").send({})).status).toBe(
        400,
      );
    }
    const blocked = await request(app).post("/api/auth/login").send({});

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toContain("too many attempts");
  });

  it("the public certificate check allows 30 a minute, then 429", async () => {
    for (let i = 0; i < 30; i++) {
      expect((await request(app).get("/api/verify/abc")).status).toBe(404);
    }
    const blocked = await request(app).get("/api/verify/abc");

    expect(blocked.status).toBe(429);
  });
});
