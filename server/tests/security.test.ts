import express from "express";
import request from "supertest";
import app from "../src/app";
import { errorHandler, notFound } from "../src/middleware/errorHandler";

describe("security headers", () => {
  it("tells the browser not to trust, frame or keep anything from the api", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toContain(
      "default-src 'none'",
    );
    expect(res.headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["cross-origin-resource-policy"]).toBe("same-site");
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("does not say which software the server runs", async () => {
    const res = await request(app).get("/api/health");

    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("cors", () => {
  it("lets our own client call the api from a browser", async () => {
    process.env.CLIENT_URL = "https://portal.example.com";
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://portal.example.com");

    expect(res.headers["access-control-allow-origin"]).toBe(
      "https://portal.example.com",
    );
    delete process.env.CLIENT_URL;
  });

  it("gives no permission to any other website", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");

    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("errors", () => {
  it("an unknown address gets a json answer, not a page", async () => {
    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "not found" });
  });

  it("a body that is not valid json gets a 400 without any details", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{ this is not json");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "the request body is not valid json" });
    expect(res.text).not.toContain("SyntaxError");
    expect(res.text).not.toContain("node_modules");
  });

  it("a body over 100 kb gets a 413", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send(
        JSON.stringify({ email: "a@b.com", password: "x".repeat(150 * 1024) }),
      );

    expect(res.status).toBe(413);
  });

  it("an unexpected crash gives a short message and never leaks the real error", async () => {
    const mini = express();
    mini.get("/boom", () => {
      throw new Error("secret detail: the database password is hunter2");
    });
    mini.use(notFound);
    mini.use(errorHandler);

    // the real error goes to our console only, so keep the test output clean
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(mini).get("/boom");
    spy.mockRestore();

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: "something went wrong" });
    expect(res.text).not.toContain("hunter2");
    expect(res.text).not.toContain("secret detail");
  });
});
