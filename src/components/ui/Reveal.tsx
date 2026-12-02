import { PropsWithChildren, useRef } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { revealVariants } from "@/lib/motion";

type RevealProps = PropsWithChildren<{
  className?: string;
  delay?: number;
  direction?: "fade" | "up" | "down" | "left" | "right" | "scale" | "image";
  once?: boolean;
}>;

export default function Reveal({ children, className = "", delay = 0, direction = "up", once = true }: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once, margin: "-64px" });
  const reducedMotion = useReducedMotion();
  const variants = revealVariants[direction];

  return (
    <motion.div
      ref={ref}
      variants={variants}
      initial={reducedMotion ? false : "hidden"}
      animate={reducedMotion || inView ? "visible" : "hidden"}
      transition={{ delay, duration: reducedMotion ? 0 : undefined }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
