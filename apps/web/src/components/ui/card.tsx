import { HTMLAttributes } from "react";

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-xl border border-line bg-paper-1 shadow-[0_1px_2px_rgba(19,28,26,0.06)] ${className}`}
      {...props}
    />
  );
}
