import type { Mail } from "./mailService";

// text from users (names, task titles) must never become html
export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function clientUrl(path = "") {
  const base = (process.env.CLIENT_URL || "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  return base + path;
}

function layout(
  title: string,
  bodyHtml: string,
  buttonText: string,
  buttonUrl: string,
) {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f3f7f6;font-family:Arial,sans-serif;color:#14231f">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
      <tr><td style="background:#061a1c;padding:18px 24px;color:#ffffff;font-weight:bold">Zalvantic Internship Portal</td></tr>
      <tr><td style="padding:24px">
        <h2 style="margin:0 0 12px">${escapeHtml(title)}</h2>
        ${bodyHtml}
        <p style="margin:24px 0 0"><a href="${escapeHtml(buttonUrl)}" style="background:#12b886;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(buttonText)}</a></p>
      </td></tr>
    </table>
  </body>
</html>`;
}

const date = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export function taskReleasedMail(p: {
  to: string;
  name: string;
  week: number;
  title: string;
  dueAt: Date;
}): Mail {
  const url = clientUrl("/my-tasks");
  const subject = `Week ${p.week} is open: ${p.title}`;
  return {
    to: p.to,
    subject,
    text: `Hi ${p.name}, the task of week ${p.week} (${p.title}) is open. The deadline is ${date(p.dueAt)}. ${url}`,
    html: layout(
      `Week ${p.week} is open`,
      `<p>Hi ${escapeHtml(p.name)},</p><p>Your new task is <strong>${escapeHtml(p.title)}</strong>. The deadline is <strong>${date(p.dueAt)}</strong>.</p>`,
      "Open my tasks",
      url,
    ),
  };
}

export function reviewReadyMail(p: {
  to: string;
  name: string;
  week: number;
  title: string;
  decision: "approved" | "changes_requested";
}): Mail {
  const url = clientUrl("/timeline");
  const outcome =
    p.decision === "approved"
      ? "approved"
      : "sent back with a request for changes";
  return {
    to: p.to,
    subject: `Your week ${p.week} task was reviewed`,
    text: `Hi ${p.name}, your task of week ${p.week} (${p.title}) was ${outcome}. Read the feedback: ${url}`,
    html: layout(
      "Your task was reviewed",
      `<p>Hi ${escapeHtml(p.name)},</p><p>Your task of week ${p.week}, <strong>${escapeHtml(p.title)}</strong>, was ${outcome}.</p>`,
      "Read the feedback",
      url,
    ),
  };
}

export function certificateReadyMail(p: {
  to: string;
  name: string;
  code: string;
}): Mail {
  const url = clientUrl("/");
  const verifyUrl = clientUrl("/verify/" + encodeURIComponent(p.code));
  return {
    to: p.to,
    subject: "Your internship certificate is ready",
    text: `Hi ${p.name}, all 8 tasks are approved and your certificate is ready. Download it: ${url} Anyone can check it here: ${verifyUrl}`,
    html: layout(
      "Your certificate is ready",
      `<p>Hi ${escapeHtml(p.name)},</p><p>All 8 of your tasks are approved. Your certificate is ready to download. Anyone can check that it is real at <a href="${escapeHtml(verifyUrl)}">${escapeHtml(verifyUrl)}</a>.</p>`,
      "Download my certificate",
      url,
    ),
  };
}

export function reviewerReminderMail(p: {
  to: string;
  name: string;
  count: number;
}): Mail {
  const url = clientUrl("/review");
  const things = p.count === 1 ? "submission is" : "submissions are";
  return {
    to: p.to,
    subject: `${p.count} ${p.count === 1 ? "submission waits" : "submissions wait"} for your review`,
    text: `Hi ${p.name}, ${p.count} ${things} waiting for your review: ${url}`,
    html: layout(
      "Submissions are waiting",
      `<p>Hi ${escapeHtml(p.name)},</p><p><strong>${p.count}</strong> ${things} waiting for your review.</p>`,
      "Open the queue",
      url,
    ),
  };
}
