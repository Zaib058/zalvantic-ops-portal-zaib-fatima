import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import Review from "../models/Review";
import { Submission } from "../models/Submission";
import { Task } from "../models/Task";
import { Intern } from "../models/Intern";
import { User } from "../models/User";
import { issueCertificateIfEligible } from "../services/certificateService";
import { writeAudit } from "../services/auditService";
import {
  notifyCertificateReady,
  notifyReviewReady,
} from "../services/notifications";

type AuthUser = { id: string; role: "admin" | "reviewer" | "intern" };
// requireAuth puts the id in res.locals, requireRole puts the role
const getAuth = (res: Response): AuthUser => ({
  id: res.locals.userId,
  role: res.locals.role,
});
const score = z.number().int().min(0).max(5);
const reviewBody = z.object({
  scores: z.object({
    correctness: score,
    codeQuality: score,
    completeness: score,
    communication: score,
  }),
  decision: z.enum(["approved", "changes_requested"]),
  feedback: z
    .string()
    .trim()
    .min(10, "Feedback must be at least 10 characters")
    .max(3000),
});

// Admin sees everything ({}), a reviewer only their domain, null = reviewer without a domain.
async function domainScope(
  auth: AuthUser,
): Promise<Record<string, unknown> | null> {
  if (auth.role === "admin") return {};
  const me: any = await User.findById(auth.id).select("domain").lean();
  if (!me?.domain) return null;
  return { domain: me.domain };
}

const inScope = (scope: Record<string, unknown>, task: any) =>
  !("domain" in scope) || String(task.domain) === String(scope.domain);

// GET /api/reviews/queue  -> pending submissions (no review yet), oldest first
export async function getQueue(req: Request, res: Response) {
  const scope = await domainScope(getAuth(res));
  if (!scope)
    return res
      .status(403)
      .json({ message: "No domain assigned to this reviewer" });

  const taskIds = await Task.find(scope).distinct("_id");
  const reviewed = await Review.distinct("submission");

  const items = await Submission.find({
    task: { $in: taskIds },
    _id: { $nin: reviewed },
  })
    .sort({ submittedAt: 1 })
    .populate("task", "title weekNumber domain dueAt")
    .populate({
      path: "intern",
      select: "user",
      populate: { path: "user", select: "name" },
    })
    .lean();

  res.json({ items });
}

// GET /api/reviews/submissions/:id  -> one submission (+ its review if any)
export async function getSubmission(req: Request, res: Response) {
  const scope = await domainScope(getAuth(res));
  if (!scope)
    return res
      .status(403)
      .json({ message: "No domain assigned to this reviewer" });

  const submission: any = await Submission.findById(req.params.id)
    .populate("task", "title brief weekNumber domain dueAt")
    .populate({
      path: "intern",
      select: "user",
      populate: { path: "user", select: "name" },
    })
    .lean()
    .catch(() => null);

  if (!submission)
    return res.status(404).json({ message: "Submission not found" });
  if (!inScope(scope, submission.task))
    return res.status(403).json({ message: "Forbidden" });

  const review = await Review.findOne({ submission: submission._id }).lean();
  res.json({ submission, review });
}

// POST /api/reviews/submissions/:id  -> create the review
export async function createReview(req: Request, res: Response) {
  const auth = getAuth(res);
  const parsed = reviewBody.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ message: "Validation failed", errors: parsed.error.flatten() });
  }

  const scope = await domainScope(auth);
  if (!scope)
    return res
      .status(403)
      .json({ message: "No domain assigned to this reviewer" });

  const submission: any = await Submission.findById(req.params.id)
    .populate("task")
    .lean()
    .catch(() => null);
  if (!submission)
    return res.status(404).json({ message: "Submission not found" });
  if (!inScope(scope, submission.task))
    return res.status(403).json({ message: "Forbidden" });

  try {
    const review = await Review.create({
      submission: submission._id,
      reviewer: auth.id,
      ...parsed.data,
    });

    // the 8th approved task gives the intern a certificate
    let certificateIssued = false;
    let certificate: { _id: unknown; code: string } | null = null;
    if (parsed.data.decision === "approved") {
      try {
        const result = await issueCertificateIfEligible(submission.intern);
        certificateIssued = result.created;
        certificate = result.certificate;
      } catch (err) {
        // the review is already saved, so a problem here must not fail the request
        console.error("certificate error:", err);
      }
    }

    // the review is saved: write it in the audit log and tell the intern.
    // None of this can fail the request.
    await writeAudit({
      actor: auth.id,
      action: "review.created",
      targetType: "Submission",
      targetId: String(submission._id),
      ip: req.ip,
      details: {
        week: submission.task.weekNumber,
        decision: parsed.data.decision,
      },
    });
    await notifyReviewReady({
      internId: submission.intern,
      week: submission.task.weekNumber,
      title: submission.task.title,
      decision: parsed.data.decision,
    });
    if (certificateIssued && certificate) {
      await writeAudit({
        actor: auth.id,
        action: "certificate.issued",
        targetType: "Certificate",
        targetId: String(certificate._id),
        ip: req.ip,
        details: { intern: String(submission.intern) },
      });
      await notifyCertificateReady(submission.intern, certificate.code);
    }

    res.status(201).json({ review, certificateIssued });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res
        .status(409)
        .json({ message: "This submission has already been reviewed" });
    }
    throw err;
  }
}

// GET /api/reviews/timeline  -> the logged-in intern's own tasks + feedback
export async function getMyTimeline(req: Request, res: Response) {
  const auth = getAuth(res);
  const intern: any = await Intern.findOne({ user: auth.id }).lean();
  if (!intern)
    return res.status(404).json({ message: "No intern profile for this user" });

  const now = new Date();
  const tasks: any[] = await Task.find({
    cohort: intern.cohort,
    domain: intern.domain,
    releaseAt: { $lte: now },
  })
    .sort({ weekNumber: 1 })
    .lean();

  const submissions: any[] = await Submission.find({
    intern: intern._id,
    task: { $in: tasks.map((t) => t._id) },
  }).lean();

  const reviews: any[] = await Review.find({
    submission: { $in: submissions.map((s) => s._id) },
  })
    .populate("reviewer", "name")
    .lean();

  const items = tasks.map((task) => {
    const submission = submissions.find(
      (s) => String(s.task) === String(task._id),
    );
    const review =
      submission &&
      reviews.find((r) => String(r.submission) === String(submission._id));
    const status = review
      ? review.decision
      : submission
        ? "submitted"
        : new Date(task.dueAt) < now
          ? "overdue"
          : "not_submitted";

    return {
      task: {
        _id: task._id,
        weekNumber: task.weekNumber,
        title: task.title,
        dueAt: task.dueAt,
      },
      status,
      submission: submission
        ? {
            links: submission.links,
            note: submission.note,
            submittedAt: submission.submittedAt,
          }
        : null,
      review: review
        ? {
            scores: review.scores,
            decision: review.decision,
            feedback: review.feedback,
            reviewerName: review.reviewer?.name,
            reviewedAt: review.createdAt,
          }
        : null,
    };
  });

  res.json({ items });
}

// PATCH /api/reviews/reviewers/:userId  (admin only) -> make a user a reviewer of one domain
const reviewerBody = z.object({
  domain: z.string().trim().min(2, "domain is too short"),
});

export async function setReviewer(req: Request, res: Response) {
  const result = reviewerBody.safeParse(req.body);
  if (!result.success) {
    const errors = result.error.issues.map((i) => ({
      field: i.path.join("."),
      message: i.message,
    }));
    return res.status(400).json({ message: "validation failed", errors });
  }

  const userId = String(req.params.userId);
  if (!isValidObjectId(userId)) {
    return res.status(404).json({ message: "user not found" });
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { role: "reviewer", domain: result.data.domain },
    { returnDocument: "after" },
  );
  if (!user) return res.status(404).json({ message: "user not found" });

  await writeAudit({
    actor: res.locals.userId,
    action: "reviewer.set",
    targetType: "User",
    targetId: String(user._id),
    ip: req.ip,
    details: { domain: result.data.domain },
  });

  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    domain: user.domain,
  });
}
