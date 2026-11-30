import request from "supertest";
import app from "../src/app";
import { User, Role } from "../src/models/User";
import { Cohort } from "../src/models/Cohort";
import { Intern } from "../src/models/Intern";
import { Task } from "../src/models/Task";

// registers a user, sets their role directly in the database, then logs in
export async function createUserAndLogin(
  email: string,
  role: Role = "intern",
  name = "Test " + role,
) {
  const password = "password123";

  await request(app).post("/api/auth/register").send({ name, email, password });

  if (role !== "intern") {
    await User.updateOne({ email }, { role });
  }

  const login = await request(app)
    .post("/api/auth/login")
    .send({ email, password });

  return {
    token: login.body.accessToken as string,
    id: login.body.user.id as string,
  };
}

// makes a cohort straight in the database and returns its id
export async function createCohort() {
  const cohort = await Cohort.create({
    name: "Batch 2026-27",
    startDate: new Date("2026-11-02"),
    domains: ["MERN / MEAN Stack", "UI / UX Design"],
  });
  return cohort.id as string;
}
// makes a user and an intern record for them, returns the token and the ids
export async function createInternUser(
  email: string,
  cohortId: string,
  domain = "MERN / MEAN Stack",
  name = "Test intern",
) {
  const user = await createUserAndLogin(email, "intern", name);
  const intern = await Intern.create({
    user: user.id,
    cohort: cohortId,
    domain,
  });
  return { token: user.token, userId: user.id, internId: intern.id as string };
}

const DAY = 24 * 60 * 60 * 1000;

// makes a task straight in the database, the dates are counted in days from now
export async function createTask(
  cohortId: string,
  releaseDays: number,
  dueDays: number,
  weekNumber = 1,
  domain = "MERN / MEAN Stack",
) {
  const task = await Task.create({
    cohort: cohortId,
    domain,
    weekNumber,
    title: `Week ${weekNumber} task`,
    brief: "Test brief",
    releaseAt: new Date(Date.now() + releaseDays * DAY),
    dueAt: new Date(Date.now() + dueDays * DAY),
  });
  return task.id as string;
}
