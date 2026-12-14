"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

/** Shared form-control surface used by every <input>, <textarea>, and
 * <AppCombobox> trigger across the app. Keeps height, padding, border,
 * border-radius, background, and focus ring identical everywhere. */
export const APP_FORM_CONTROL =
  "w-full h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900/80 px-3 py-2 text-sm leading-none text-zinc-900 dark:text-zinc-100 transition-colors focus:outline-none focus:ring-1 focus:ring-zinc-500 dark:focus:ring-zinc-400 focus:border-zinc-500 dark:focus:border-zinc-700 disabled:opacity-60";

export const AppInput = forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={cn(APP_FORM_CONTROL, className)} {...props} />
  ),
);

AppInput.displayName = "AppInput";

export const AppTextarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(APP_FORM_CONTROL, className)}
      {...props}
    />
  ),
);

AppTextarea.displayName = "AppTextarea";
