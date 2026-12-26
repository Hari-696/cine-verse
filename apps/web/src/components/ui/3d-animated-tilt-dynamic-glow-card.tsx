"use client";

import React, { useState, useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { cn } from "@/lib/utils";

export interface TiltGlowCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  layout?: "default" | "split";
  title?: string;
  value?: string | number | React.ReactNode;
  subtitle?: string;
  trend?: string;
}

export const TiltGlowCard = React.forwardRef<HTMLDivElement, TiltGlowCardProps>(
  ({ className, children, layout = "default", title, value, subtitle, trend, ...props }, ref) => {
    const cardRef = useRef<HTMLDivElement>(null);

    const x = useMotionValue(0);
    const y = useMotionValue(0);

    const mouseXSpring = useSpring(x, { stiffness: 300, damping: 30 });
    const mouseYSpring = useSpring(y, { stiffness: 300, damping: 30 });

    const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["10deg", "-10deg"]);
    const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-10deg", "10deg"]);

    const [isHovered, setIsHovered] = useState(false);

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const xPct = mouseX / width - 0.5;
      const yPct = mouseY / height - 0.5;
      x.set(xPct);
      y.set(yPct);
    };

    const handleMouseLeave = () => {
      setIsHovered(false);
      x.set(0);
      y.set(0);
    };

    return (
      <motion.div
        ref={(node) => {
          (cardRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
          if (typeof ref === "function") {
            ref(node);
          } else if (ref) {
            (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
          }
        }}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX: isHovered ? rotateX : 0,
          rotateY: isHovered ? rotateY : 0,
          transformStyle: "preserve-3d",
        } as any}
        className={cn(
          "relative rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl transition-shadow duration-300 hover:shadow-2xl overflow-hidden tilt-glow-card",
          layout === "split" && "col-span-full md:col-span-2 flex flex-col md:flex-row items-center justify-between gap-6",
          className
        )}
        {...props as any}
      >
        {/* Dynamic glow effect layer */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-500 rounded-2xl"
          style={{
            opacity: isHovered ? 1 : 0,
            background: "radial-gradient(800px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), color-mix(in srgb, var(--primary) 15%, transparent), transparent 40%)",
          }}
        />

        <div className="relative z-10 w-full" style={{ transform: "translateZ(30px)" }}>
          {title && (
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
              {trend && (
                <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {trend}
                </span>
              )}
            </div>
          )}
          {value !== undefined && (
            <div className="text-3xl font-bold tracking-tight text-foreground mb-1">
              {value}
            </div>
          )}
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
          {children}
        </div>
      </motion.div>
    );
  }
);

TiltGlowCard.displayName = "TiltGlowCard";
