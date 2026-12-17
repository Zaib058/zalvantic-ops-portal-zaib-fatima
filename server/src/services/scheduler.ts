import cron from "node-cron";
import { Intern } from "../models/Intern";
import { Task } from "../models/Task";
import { Submission } from "../models/Submission";
import { User } from "../models/User";
import Review from "../models/Review";
import { DAY, LATE_DAYS } from "./taskRules";
import { sendMail } from "./mailService";
import { reviewerReminderMail, taskReleasedMail } from "./mailTemplates";
import { writeAudit } from "./auditService";

// a task that should have been released longer ago than this (for example
// because the server was off) is marked as released, but nobody gets a mail
const CATCH_UP_DAYS = 7;

// a reviewer gets one reminder a day at most
const REMINDER_EVERY_HOURS = 24;

// Step 1: tasks whose release time has come get released, once, and the
// interns of that cohort and domain get a mail.
export async function releaseDueTasks(now: Date) {
  const due = await Task.find({ releaseAt: { $lte: now }, releasedAt: null });
  let released = 0;
  let mailed = 0;

  for (const task of due) {
    // claim the task first: if two servers run at the same moment, only one wins
    const claimed = await Task.findOneAndUpdate(
      { _id: task._id, releasedAt: null },
      { releasedAt: now },
      { returnDocument: "after" },
    );
    if (!claimed) continue;
    released++;

    const tooOld =
      now.getTime() - task.releaseAt.getTime() > CATCH_UP_DAYS * DAY;
    let mailedForTask = 0;

    if (!tooOld) {
      const interns = await Intern.find({
        cohort: task.cohort,
        domain: task.domain,
        status: "active",
      }).populate("user", "name email");

      for (const intern of interns) {
        const user = intern.user as unknown as { name: string; email: string };
        await sendMail(
          taskReleasedMail({
            to: user.email,
            name: user.name,
            week: task.weekNumber,
            title: task.title,
            dueAt: task.dueAt,
          }),
        );
        mailedForTask++;
      }
    }
    mailed += mailedForTask;

    // the system did this, so there is no actor
    await writeAudit({
      action: "task.released",
      targetType: "Task",
      targetId: String(task._id),
      details: {
        week: task.weekNumber,
        domain: task.domain,
        mailed: mailedForTask,
      },
    });
  }

  return { released, mailed };
}

// Step 2: tasks whose late days are over get closed, once.
export async function closeFinishedTasks(now: Date) {
  const finished = await Task.find({
    closedAt: null,
    dueAt: { $lte: new Date(now.getTime() - LATE_DAYS * DAY) },
  });
  let closed = 0;

  for (const task of finished) {
    const claimed = await Task.findOneAndUpdate(
      { _id: task._id, closedAt: null },
      { closedAt: now },
      { returnDocument: "after" },
    );
    if (!claimed) continue;
    closed++;
    await writeAudit({
      action: "task.closed",
      targetType: "Task",
      targetId: String(task._id),
      details: { week: task.weekNumber, domain: task.domain },
    });
  }

  return { closed };
}

// Step 3: a reviewer with submissions waiting gets a mail, once a day at most.
export async function remindReviewers(now: Date) {
  const reviewers = await User.find({
    role: "reviewer",
    domain: { $exists: true, $ne: null },
  });
  const reviewed = await Review.distinct("submission");
  let reminded = 0;

  for (const reviewer of reviewers) {
    const last = reviewer.lastReminderAt;
    if (
      last &&
      now.getTime() - last.getTime() < REMINDER_EVERY_HOURS * 60 * 60 * 1000
    ) {
      continue;
    }

    // the same rule as the queue: submissions of my domain without a review
    const taskIds = await Task.find({ domain: reviewer.domain }).distinct(
      "_id",
    );
    const waiting = await Submission.countDocuments({
      task: { $in: taskIds },
      _id: { $nin: reviewed },
    });
    if (waiting === 0) continue;

    await sendMail(
      reviewerReminderMail({
        to: reviewer.email,
        name: reviewer.name,
        count: waiting,
      }),
    );
    await User.updateOne({ _id: reviewer._id }, { lastReminderAt: now });
    reminded++;
  }

  return { reminded };
}

// all three steps, in order. `now` can be set, so a test can move the clock.
export async function runScheduledJobs(now = new Date()) {
  const release = await releaseDueTasks(now);
  const close = await closeFinishedTasks(now);
  const reminders = await remindReviewers(now);
  return { ...release, ...close, ...reminders };
}

let running = false;

// every full hour, and once right now to catch up on what was missed
export function startScheduler() {
  if (process.env.SCHEDULER === "off") {
    console.log("scheduler is off");
    return;
  }

  async function tick() {
    // do not start a second run while the first one is still working
    if (running) return;
    running = true;
    try {
      const result = await runScheduledJobs();
      console.log("scheduler:", JSON.stringify(result));
    } catch (err) {
      console.error("scheduler failed:", err);
    } finally {
      running = false;
    }
  }

  cron.schedule("0 * * * *", tick);
  void tick();
  console.log("scheduler started: every full hour");
}
