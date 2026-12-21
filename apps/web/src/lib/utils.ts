import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function copyToClipboard(text: string) {
  if (typeof window === "undefined") return;
  navigator.clipboard.writeText(text);
}
