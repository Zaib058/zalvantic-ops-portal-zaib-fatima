import { rateLimit } from "express-rate-limit";

// The limits are switched off while the tests run, because the tests call
// the api hundreds of times from one address. A test that checks the
// limits sets RATE_LIMIT=on.
const skip = () =>
  process.env.NODE_ENV === "test" && process.env.RATE_LIMIT !== "on";

export function makeLimiter(options: {
  windowMs: number;
  limit: number;
  message: string;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip,
    handler: (req, res) => {
      res.status(429).json({ message: options.message });
    },
  });
}

const MINUTE = 60 * 1000;

// everything under /api: normal use never comes close to this
export const apiLimiter = makeLimiter({
  windowMs: 15 * MINUTE,
  limit: 600,
  message: "too many requests, please slow down",
});

// logging in and registering: this stops somebody from trying passwords
export const authLimiter = makeLimiter({
  windowMs: 15 * MINUTE,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 10,
  message: "too many attempts, please try again in a few minutes",
});

// the public certificate check
export const verifyLimiter = makeLimiter({
  windowMs: MINUTE,
  limit: 30,
  message: "too many checks, please try again in a minute",
});
