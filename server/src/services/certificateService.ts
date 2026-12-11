import { randomBytes } from "crypto";
import { Types } from "mongoose";
import { Certificate } from "../models/Certificate";
import { Intern } from "../models/Intern";
import { Task } from "../models/Task";
import { Submission } from "../models/Submission";
import Review from "../models/Review";

// an intern needs an approved review for every one of the 8 weeks
export const REQUIRED_TASKS = 8;

// 24 random bytes become 32 characters, there is no way to guess the next one
export function generateCode() {
  return randomBytes(24).toString("base64url");
}

// how many weeks of this intern's own cohort and domain have an approved review
export async function countApprovedTasks(internId: string | Types.ObjectId) {
  const intern = await Intern.findById(internId).lean();
  if (!intern) return 0;

  const tasks = await Task.find({
    cohort: intern.cohort,
    domain: intern.domain,
  })
    .select("_id weekNumber")
    .lean();

  const submissions = await Submission.find({
    intern: intern._id,
    task: { $in: tasks.map((t) => t._id) },
  })
    .select("_id task")
    .lean();

  const approved = await Review.find({
    submission: { $in: submissions.map((s) => s._id) },
    decision: "approved",
  })
    .select("submission")
    .lean();

  const approvedSubmissions = new Set(
    approved.map((r) => String(r.submission)),
  );
  const approvedTasks = new Set(
    submissions
      .filter((s) => approvedSubmissions.has(String(s._id)))
      .map((s) => String(s.task)),
  );

  // there is only one task for each week, so this counts weeks
  return tasks.filter((t) => approvedTasks.has(String(t._id))).length;
}

// makes the certificate when the 8th task is approved, does nothing before that
export async function issueCertificateIfEligible(
  internId: string | Types.ObjectId,
) {
  const existing = await Certificate.findOne({ intern: internId });
  if (existing) return { certificate: existing, created: false };

  const approved = await countApprovedTasks(internId);
  if (approved < REQUIRED_TASKS) return { certificate: null, created: false };

  // in the very unlikely case that a code already exists, try again
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const certificate = await Certificate.create({
        intern: internId,
        code: generateCode(),
      });
      return { certificate, created: true };
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
      // the same intern got a certificate at the same moment
      const again = await Certificate.findOne({ intern: internId });
      if (again) return { certificate: again, created: false };
    }
  }
  throw new Error("could not make a unique certificate code");
}
