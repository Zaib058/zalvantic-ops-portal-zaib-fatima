import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app";
import { User } from "../src/models/User";
import { Cohort } from "../src/models/Cohort";
import { Intern } from "../src/models/Intern";
import { Certificate } from "../src/models/Certificate";
import { generateCode } from "../src/services/certificateService";
import { createCohort, createInternUser } from "./helpers";

const WEB = "MERN / MEAN Stack";

// a certificate made straight in the database for a holder with a known name
async function makeCertificate() {
  const cohortId = await createCohort();
  const intern = await createInternUser(
    "holder@test.com",
    cohortId,
    WEB,
    "Zaib Fatima",
  );
  const code = generateCode();
  await Certificate.create({ intern: intern.internId, code });
  return { code };
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URI_TEST as string);
});

afterEach(async () => {
  await Certificate.deleteMany({});
  await Intern.deleteMany({});
  await Cohort.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("GET /api/verify/:code", () => {
  it("shows the holder, the domain and the date, without any login", async () => {
    const { code } = await makeCertificate();

    // note: no Authorization header at all
    const res = await request(app).get(`/api/verify/${code}`);

    expect(res.status).toBe(200);
    expect(res.body.valid).toBe(true);
    expect(res.body.holder).toBe("Zaib Fatima");
    expect(res.body.domain).toBe(WEB);
    expect(new Date(res.body.issuedAt).getTime()).not.toBeNaN();
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("only returns what the page needs, no email and no ids", async () => {
    const { code } = await makeCertificate();

    const res = await request(app).get(`/api/verify/${code}`);

    expect(Object.keys(res.body).sort()).toEqual([
      "domain",
      "holder",
      "issuedAt",
      "valid",
    ]);
    expect(JSON.stringify(res.body)).not.toContain("holder@test.com");
  });

  it("a wrong code gives not found", async () => {
    await makeCertificate();

    const res = await request(app).get(`/api/verify/${generateCode()}`);

    expect(res.status).toBe(404);
    expect(res.body.valid).toBe(false);
    expect(res.body.message).toBe("Certificate not found");
  });

  it("a code in a wrong format gives the same not found", async () => {
    await makeCertificate();

    for (const bad of [
      "abc",
      "1",
      "x".repeat(200),
      "%24ne",
      "..%2F..%2Fetc",
      "a b c d e f g h i j k l m n o p",
    ]) {
      const res = await request(app).get(`/api/verify/${bad}`);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        valid: false,
        message: "Certificate not found",
      });
    }
  });
});
