import { request } from "./request";

// the rubric: the server expects these four keys, each scored 0 to 5
export const RUBRIC = [
  { key: "correctness", label: "Correctness" },
  { key: "codeQuality", label: "Code quality" },
  { key: "completeness", label: "Completeness" },
  { key: "communication", label: "Communication" },
] as const;

export type RubricKey = (typeof RUBRIC)[number]["key"];
export type Scores = Record<RubricKey, number>;
export type Decision = "approved" | "changes_requested";

type Person = { user: { name: string } | null } | null;

export type QueueItem = {
  _id: string;
  submittedAt: string;
  late: boolean;
  task: { title: string; weekNumber: number; domain: string; dueAt: string };
  intern: Person;
};

export type SubmissionDetail = {
  submission: {
    _id: string;
    links: string[];
    note: string;
    late: boolean;
    submittedAt: string;
    task: { title: string; brief: string; weekNumber: number; domain: string };
    intern: Person;
  };
  review: { decision: Decision; feedback: string } | null;
};

export type TimelineStatus =
  | "not_submitted"
  | "overdue"
  | "submitted"
  | "approved"
  | "changes_requested";

export type TimelineItem = {
  task: { _id: string; weekNumber: number; title: string; dueAt: string };
  status: TimelineStatus;
  submission: { links: string[]; note: string; submittedAt: string } | null;
  review: {
    scores: Scores;
    decision: Decision;
    feedback: string;
    reviewerName?: string;
    reviewedAt: string;
  } | null;
};

export function getQueue() {
  return request<{ items: QueueItem[] }>("/api/reviews/queue");
}

export function getSubmission(id: string) {
  return request<SubmissionDetail>("/api/reviews/submissions/" + id);
}

export function sendReview(
  id: string,
  body: { scores: Scores; decision: Decision; feedback: string },
) {
  return request<unknown>("/api/reviews/submissions/" + id, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function getTimeline() {
  return request<{ items: TimelineItem[] }>("/api/reviews/timeline");
}
