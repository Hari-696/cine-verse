"use client";

import React, { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface CarouselItem {
  id: string | number;
  title: string | null;
  caption?: string | null;
  src: string | null;
  badge?: string;
}

export interface TiltCascadeCarouselProps {
  items: CarouselItem[];
  height?: string;
  slideSize?: string;
  loop?: boolean;
  background?: string;
  ariaLabel?: string;
  onSelect?: (item: CarouselItem) => void;
  className?: string;
}

export function TiltCascadeCarousel({
  items,
  height = "380px",
  slideSize = "clamp(150px, 32vw, 230px)",
  ariaLabel = "Featured titles carousel",
  onSelect,
  className,
}: TiltCascadeCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [, setActiveIndex] = useState(0);

  const scrollBy = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const amount = direction === "left" ? -320 : 320;
    scrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const scrollLeft = scrollRef.current.scrollLeft;
    const itemWidth = scrollRef.current.firstElementChild?.clientWidth || 220;
    const index = Math.round(scrollLeft / itemWidth);
    setActiveIndex(Math.max(0, Math.min(index, items.length - 1)));
  };

  if (!items || items.length === 0) return null;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      className={cn("relative w-full group", className)}
      style={{ height }}
    >
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex items-center gap-4 overflow-x-auto scrollbar-none snap-x snap-mandatory h-full px-4 sm:px-6 lg:px-8 py-2"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {items.map((item, idx) => (
          <div
            key={item.id}
            onClick={() => onSelect?.(item)}
            className="flex-shrink-0 snap-start cursor-pointer group/card relative rounded-xl overflow-hidden border border-border bg-card shadow-lg transition-all duration-300 hover:scale-105 hover:shadow-xl"
            style={{ width: slideSize, height: "calc(100% - 16px)" }}
            role="group"
            aria-roledescription="slide"
            aria-label={`Slide ${idx + 1} of ${items.length}: ${item.title || "Item"}`}
          >
            <img
              src={item.src || "/placeholder.jpg"}
              alt={item.title || "Featured slide"}
              className="w-full h-full object-cover transition-transform duration-500 group-hover/card:scale-110"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-90 transition-opacity" />
            <div className="absolute bottom-0 inset-x-0 p-4 text-white">
              {item.badge && (
                <span className="inline-block mb-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-primary text-primary-foreground">
                  {item.badge}
                </span>
              )}
              <h4 className="text-sm font-semibold line-clamp-1">{item.title || "Untitled"}</h4>
              {item.caption && <p className="text-xs text-zinc-300 mt-0.5">{item.caption}</p>}
            </div>
          </div>
        ))}
      </div>

      {/* Navigation Controls */}
      <button
        onClick={() => scrollBy("left")}
        aria-label="Previous slide"
        className="absolute left-2 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-background/80 border border-border flex items-center justify-center text-foreground shadow-md opacity-0 group-hover:opacity-100 transition-opacity focus:opacity-100"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        onClick={() => scrollBy("right")}
        aria-label="Next slide"
        className="absolute right-2 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-background/80 border border-border flex items-center justify-center text-foreground shadow-md opacity-0 group-hover:opacity-100 transition-opacity focus:opacity-100"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
};
