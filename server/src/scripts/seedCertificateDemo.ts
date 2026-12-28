// Makes demo data for the certificate: an intern with 7 approved weeks and
// the 8th submission waiting. Approve that one as the reviewer and the
// certificate appears. Run it again to start over.
//
//   npm run seed:demo
//   npm run seed:demo -- "Zaib Fatima" (the name that goes on the certificate)

import path from "path";
import dotenv from "dotenv";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { User } from "../models/User";
import { Cohort } from "../models/Cohort";
import { Intern } from "../models/Intern";
import { Task } from "../models/Task";
import { Submission } from "../models/Submission";
import { Certificate } from "../models/Certificate";
import Review from "../models/Review";

// The same .env as the server, it is in the repo root
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

const DOMAIN = "MERN / MEAN Stack";
const COHORT_NAME = "Certificate Demo";
const INTERN_EMAIL = "certdemo@demo.com";
const REVIEWER_EMAIL = "certreviewer@demo.com";
const ADMIN_EMAIL = "certadmin@demo.com";
const PASSWORD = "password123";
const DAY = 24 * 60 * 60 * 1000;

async function removeOldDemoData() {
  const users = await User.find({
    email: {
      $in: [INTERN_EMAIL, REVIEWER_EMAIL, ADMIN_EMAIL],
    },
  });

  const cohort = await Cohort.findOne({ name: COHORT_NAME });

  const interns = await Intern.find({
    $or: [
      { user: { $in: users.map((u) => u._id) } },
      ...(cohort ? [{ cohort: cohort._id }] : []),
    ],
  });

  const internIds = interns.map((i) => i._id);

  const tasks = cohort ? await Task.find({ cohort: cohort._id }) : [];

  const submissions = await Submission.find({
    $or: [
      { intern: { $in: internIds } },
      { task: { $in: tasks.map((t) => t._id) } },
    ],
  });

  await Review.deleteMany({
    submission: { $in: submissions.map((s) => s._id) },
  });

  await Certificate.deleteMany({
    intern: { $in: internIds },
  });

  await Submission.deleteMany({
    _id: { $in: submissions.map((s) => s._id) },
  });

  await Task.deleteMany({
    _id: { $in: tasks.map((t) => t._id) },
  });

  await Intern.deleteMany({
    _id: { $in: internIds },
  });

  await Cohort.deleteMany({
    name: COHORT_NAME,
  });

  // FIX: Delete all three demo accounts, including the admin.
  await User.deleteMany({
    email: {
      $in: [INTERN_EMAIL, REVIEWER_EMAIL, ADMIN_EMAIL],
    },
  });
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.log("Missing MONGO_URI in .env");
    process.exit(1);
  }

  const internName = process.argv[2] || "Demo Intern";

  await mongoose.connect(process.env.MONGO_URI);

  console.log("Connected to MongoDB.");

  // Remove previous demo data before creating fresh records.
  await removeOldDemoData();

  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  // Create intern account
  const internUser = await User.create({
    name: internName,
    email: INTERN_EMAIL,
    passwordHash,
    role: "intern",
  });

  // Create reviewer account
  const reviewer = await User.create({
    name: "Demo Reviewer",
    email: REVIEWER_EMAIL,
    passwordHash,
    role: "reviewer",
    domain: DOMAIN,
  });

  // Create admin account
  await User.create({
    name: "Demo Admin",
    email: ADMIN_EMAIL,
    passwordHash,
    role: "admin",
  });

  const now = Date.now();

  // Create cohort
  const cohort = await Cohort.create({
    name: COHORT_NAME,
    startDate: new Date(now - 60 * DAY),
    domains: [DOMAIN],
  });

  // Create intern profile
  const intern = await Intern.create({
    user: internUser._id,
    cohort: cohort._id,
    domain: DOMAIN,
    status: "active",
  });

  const titles = [
    "Set up the project and log in",
    "Add roles and the first real data",
    "Organise people into cohorts and domains",
    "Weekly tasks and submissions",
    "Close the loop with reviews",
    "Prove a certificate is real",
    "Automate and harden",
    "Make it shippable",
  ];

  // Create 8 weekly tasks and submissions
  for (let week = 1; week <= 8; week++) {
    const releaseAt = new Date(now - (60 - (week - 1) * 7) * DAY);

    const dueAt = new Date(releaseAt.getTime() + 6 * DAY);

    const task = await Task.create({
      cohort: cohort._id,
      domain: DOMAIN,
      weekNumber: week,
      title: titles[week - 1],
      brief: `The task of week ${week}.`,
      releaseAt,
      dueAt,
    });

    const submission = await Submission.create({
      task: task._id,
      intern: intern._id,
      links: ["https://github.com/demo/zalvantic-ops-portal-demo"],
      note: `My work for week ${week}`,
      submittedAt: new Date(releaseAt.getTime() + 3 * DAY),
    });

    // Weeks 1 to 7 are approved.
    // Week 8 waits for reviewer approval.
    if (week <= 7) {
      await Review.create({
        submission: submission._id,
        reviewer: reviewer._id,
        scores: {
          correctness: 4,
          codeQuality: 4,
          completeness: 5,
          communication: 4,
        },
        decision: "approved",
        feedback: `Good work in week ${week}, clean and complete.`,
      });
    }
  }

  console.log("");
  console.log("Demo data is ready.");
  console.log(
    `  intern:   ${INTERN_EMAIL} / ${PASSWORD} (name on certificate: ${internName})`,
  );
  console.log(`  reviewer: ${REVIEWER_EMAIL} / ${PASSWORD}`);
  console.log(`  admin:    ${ADMIN_EMAIL} / ${PASSWORD}`);

  console.log(
    "  Log in as the reviewer, open Reviews and approve the week 8 submission.",
  );

  console.log(
    "  Then log in as the intern: the certificate is on the dashboard.",
  );

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Certificate demo seeding failed:", err);

  await mongoose.disconnect().catch(() => {});

  process.exit(1);
});
