import { outbox, sendMail } from "../src/services/mailService";
import {
  certificateReadyMail,
  escapeHtml,
  reviewReadyMail,
  reviewerReminderMail,
  taskReleasedMail,
} from "../src/services/mailTemplates";

beforeEach(() => {
  outbox.length = 0;
  process.env.CLIENT_URL = "https://portal.example.com";
});

afterAll(() => {
  delete process.env.CLIENT_URL;
});

describe("sending mail", () => {
  it("keeps the mail in the outbox during tests instead of sending it", async () => {
    await sendMail({
      to: "a@test.com",
      subject: "Hello",
      text: "Hi",
      html: "<p>Hi</p>",
    });

    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("a@test.com");
    expect(outbox[0].subject).toBe("Hello");
  });
});

describe("mail templates", () => {
  it("the release mail names the week, the task and the deadline", () => {
    const mail = taskReleasedMail({
      to: "a@test.com",
      name: "Zaib",
      week: 3,
      title: "Cohorts and import",
      dueAt: new Date("2026-12-20T00:00:00Z"),
    });

    expect(mail.subject).toBe("Week 3 is open: Cohorts and import");
    expect(mail.text).toContain("20 December 2026");
    expect(mail.html).toContain("https://portal.example.com/my-tasks");
  });

  it("the review mail says what the decision was", () => {
    const approved = reviewReadyMail({
      to: "a@test.com",
      name: "Zaib",
      week: 2,
      title: "T",
      decision: "approved",
    });
    const changes = reviewReadyMail({
      to: "a@test.com",
      name: "Zaib",
      week: 2,
      title: "T",
      decision: "changes_requested",
    });

    expect(approved.text).toContain("approved");
    expect(changes.text).toContain("request for changes");
    expect(approved.html).toContain("https://portal.example.com/timeline");
  });

  it("the certificate mail has the verify link with the code", () => {
    const mail = certificateReadyMail({
      to: "a@test.com",
      name: "Zaib",
      code: "abc_123-XYZ",
    });

    expect(mail.text).toContain(
      "https://portal.example.com/verify/abc_123-XYZ",
    );
  });

  it("the reviewer mail counts the submissions", () => {
    expect(
      reviewerReminderMail({ to: "r@test.com", name: "R", count: 1 }).subject,
    ).toBe("1 submission waits for your review");
    expect(
      reviewerReminderMail({ to: "r@test.com", name: "R", count: 4 }).subject,
    ).toBe("4 submissions wait for your review");
  });

  it("text from users can't put html or scripts into a mail", () => {
    const mail = taskReleasedMail({
      to: "a@test.com",
      name: '<script>alert("x")</script>',
      week: 1,
      title: "<b>bold</b>",
      dueAt: new Date(),
    });

    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("<b>bold</b>");
    expect(mail.html).toContain("&lt;script&gt;");
    expect(escapeHtml("a & b")).toBe("a &amp; b");
  });
});
