import { PropsWithChildren } from "react";
import Reveal from "@/components/ui/Reveal";

export default function ImageReveal({ children, className = "" }: PropsWithChildren<{ className?: string }>) {
  return <Reveal direction="image" className={`overflow-hidden ${className}`}>{children}</Reveal>;
}
