import { PropsWithChildren } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { motionEase, motionDuration } from "@/lib/motion";

type SectionRevealProps = PropsWithChildren<Omit<HTMLMotionProps<"section">, "children">>;

export default function SectionReveal({ children, ...props }: SectionRevealProps) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.section
      {...props}
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: reducedMotion ? 0 : motionDuration.reveal, ease: motionEase }}
    >
      {children}
    </motion.section>
  );
}
