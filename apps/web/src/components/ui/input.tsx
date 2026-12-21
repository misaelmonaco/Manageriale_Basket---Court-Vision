import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-10 w-full rounded-[8px] border border-input bg-background px-3 text-sm text-foreground outline-none transition file:text-foreground placeholder:text-muted-foreground focus-visible:border-[#1D4ED8] focus-visible:ring-[3px] focus-visible:ring-[#1D4ED8]/25",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
