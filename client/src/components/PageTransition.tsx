import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

// fades and slides a page in and out when the route changes
export default function PageTransition({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduce ? 0 : -8 }}
      transition={{ duration: reduce ? 0 : 0.25, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
