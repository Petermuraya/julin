import type { Variants } from "framer-motion";

export const motionDuration = {
  micro: 0.18,
  control: 0.22,
  card: 0.3,
  reveal: 0.48,
  page: 0.28,
  hero: 0.85,
} as const;

export const motionEase = [0.22, 1, 0.36, 1] as const;

const revealTransition = { duration: motionDuration.reveal, ease: motionEase };

export const revealVariants: Record<string, Variants> = {
  fade: {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: revealTransition },
  },
  up: {
    hidden: { opacity: 0, y: 18 },
    visible: { opacity: 1, y: 0, transition: revealTransition },
  },
  down: {
    hidden: { opacity: 0, y: -18 },
    visible: { opacity: 1, y: 0, transition: revealTransition },
  },
  left: {
    hidden: { opacity: 0, x: 18 },
    visible: { opacity: 1, x: 0, transition: revealTransition },
  },
  right: {
    hidden: { opacity: 0, x: -18 },
    visible: { opacity: 1, x: 0, transition: revealTransition },
  },
  scale: {
    hidden: { opacity: 0, scale: 0.98 },
    visible: { opacity: 1, scale: 1, transition: revealTransition },
  },
  image: {
    hidden: { opacity: 0, scale: 1.025 },
    visible: { opacity: 1, scale: 1, transition: { duration: 0.7, ease: motionEase } },
  },
};

export const staggerVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.07, delayChildren: 0.04 },
  },
};

export const childRevealVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: motionDuration.card, ease: motionEase } },
};

export const pageTransitionVariants: Variants = {
  initial: { opacity: 0, y: 7 },
  enter: { opacity: 1, y: 0, transition: { duration: motionDuration.page, ease: motionEase } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.16, ease: "easeInOut" } },
};

export const cardHover = {
  y: -3,
  transition: { duration: motionDuration.card, ease: motionEase },
};
