import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2", {
  variants: {
    variant: {
      default: "bg-[#123B35] text-white hover:bg-[#0D2F2A] focus-visible:outline-[#123B35]",
      secondary: "bg-[#C6A66B] text-[#111827] hover:bg-[#b8985e] focus-visible:outline-[#18394D]",
      outline: "border border-slate-300 bg-[var(--brand-paper)] text-slate-900 hover:bg-[var(--brand-tint)] focus-visible:outline-[#123B35]",
      ghost: "text-slate-800 hover:bg-slate-100 focus-visible:outline-[#123B35]",
      destructive: "bg-red-700 text-white hover:bg-red-800 focus-visible:outline-red-700",
    },
    size: { default: "h-10 px-4 py-2", sm: "h-9 rounded-md px-3", lg: "h-11 rounded-md px-6", icon: "h-10 w-10" },
  },
  defaultVariants: { variant: "default", size: "default" },
});
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { asChild?: boolean }
export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
