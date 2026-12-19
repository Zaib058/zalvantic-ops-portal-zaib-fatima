import { NextFunction, Request, Response } from "express";

// an address that does not exist gets a json answer, not an html page
export function notFound(req: Request, res: Response) {
  res.status(404).json({ message: "not found" });
}

// The last stop for every error. The person who asked gets a short,
// safe message. The real error, with its details, is only written in
// our own console, never sent out.
export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) return next(err);

  // a body that is not valid json, or is too big: the caller's mistake
  if (err?.type === "entity.parse.failed") {
    return res
      .status(400)
      .json({ message: "the request body is not valid json" });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ message: "the request body is too large" });
  }
  // a bad file upload (too big, wrong field)
  if (err?.name === "MulterError") {
    return res.status(400).json({ message: "the file could not be accepted" });
  }

  console.error("unhandled error:", err);
  res.status(500).json({ message: "something went wrong" });
}
