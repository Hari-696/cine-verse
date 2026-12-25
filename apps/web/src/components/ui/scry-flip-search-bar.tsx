/**
 * Scry — Animated Expanding Search Bar, a free piece by Code and Chill.
 * Full component: https://codeandchill.store/components/scry?utm_source=21st&utm_medium=code
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from "motion/react";

/* Scry — a round search icon that opens into a search field.
   The field is a two-sided pill hinged on its own centre line: it flips over
   into place while the button glides to the far corner and becomes the
   close. Both moves share one critically damped spring (no bounce), so
   they stay in step and never wobble. */

export type ScrySkin = {
  /** Field and resting-button colour */
  face: string;
  /** Icon, text and open-button colour */
  mark: string;
  /** Placeholder colour */
  ghost: string;
};

export const SKINS = {
  paper: { face: "#ffffff", mark: "#003568", ghost: "#667080" },
  ink: { face: "#0f2336", mark: "#eef4fb", ghost: "#93a6bd" },
  coral: { face: "#ffffff", mark: "#b3245b", ghost: "#7b6a73" },
  slate: { face: "#ffffff", mark: "#2f3a4a", ghost: "#667080" },
} satisfies Record<string, ScrySkin>;

/** Cine-Verse theme-aligned Scry palettes for Light and Dark modes. */
export const CINE_SCRY_SKINS = {
  light: { face: "#ffffff", mark: "#18181b", ghost: "#71717a" },
  dark: { face: "#18181b", mark: "#f4f4f5", ghost: "#a1a1aa" },
} satisfies Record<"light" | "dark", ScrySkin>;

export type ScrySearchProps = {
  /** Pill height in px; every other size is measured off it */
  size?: number;
  placeholder?: string;
  label?: string;
  skin?: keyof typeof SKINS | ScrySkin;
  /** Open/close duration in seconds */
  duration?: number;
  defaultOpen?: boolean;
  /** Called on every input change and with "" when cleared */
  onQueryChange?: (query: string) => void;
  /** Called with the trimmed query on Enter */
  onSearch?: (query: string) => void;
  /** Show a small "Searched for …" line under the field */
  showEcho?: boolean;
  className?: string;
};

export default function ScrySearch({
  size = 72,
  placeholder = "Search something…",
  label = "Search",
  skin = "paper",
  duration = 0.7,
  defaultOpen = false,
  onQueryChange,
  onSearch,
  showEcho = false,
  className = "",
}: ScrySearchProps) {
  const colors: ScrySkin = typeof skin === "string" ? SKINS[skin] : skin;
  const reduce = useReducedMotion();
  const id = useId();
  const inputId = `scry-${id}`;

  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const [echo, setEcho] = useState<string | null>(null);
  const [width, setWidth] = useState(size * 5.023);

  const formRef = useRef<HTMLFormElement>(null);
  const seatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  // Proportions measured off the original: width 5.023h, inset .151h.
  const h = size;
  const inset = h * 0.151;
  const d = h - inset * 2;
  const travel = Math.max(0, width / 2 - inset - d / 2);
  const hasText = query.trim() !== "";

  // The seat is the open pill's box at all times, so nothing reflows. Its real
  // width (capped by the container) sets the button's travel.
  useLayoutEffect(() => {
    const el = seatRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const spring: Transition = reduce
    ? { duration: 0 }
    : { type: "spring", bounce: 0, duration };

  // The flip covers twice the angle of a plain turn, so it gets a little longer.
  const flipSpring: Transition = reduce
    ? { duration: 0 }
    : { type: "spring", bounce: 0, duration: duration * 1.15 };

  const doOpen = useCallback(() => {
    setOpen(true);
    requestAnimationFrame(() =>
      inputRef.current?.focus({ preventScroll: true }),
    );
  }, []);

  const doClose = useCallback((refocus: boolean) => {
    setOpen(false);
    setEcho(null);
    if (refocus) btnRef.current?.focus({ preventScroll: true });
  }, []);

  const doClear = () => {
    setQuery("");
    setEcho(null);
    onQueryChange?.("");
    inputRef.current?.focus();
  };

  const onButton = () => {
    if (!open) return doOpen();
    if (hasText) return doClear();
    doClose(true);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return inputRef.current?.focus();
    onSearch?.(q);
    setEcho(q);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open) return;
    e.preventDefault();
    if (hasText) doClear();
    else doClose(true);
  };

  // A press anywhere else closes an empty field.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (formRef.current?.contains(e.target as Node)) return;
      if (inputRef.current?.value.trim()) return;
      doClose(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, doClose]);

  // Tabbing out of an empty field closes it.
  const onBlur = () => {
    requestAnimationFrame(() => {
      const f = formRef.current;
      if (
        f &&
        !f.contains(document.activeElement) &&
        !inputRef.current?.value.trim()
      )
        doClose(false);
    });
  };

  const btnName = !open ? label : hasText ? "Clear search" : "Close search";
  const fast: Transition = reduce
    ? { duration: 0 }
    : { duration: 0.22, ease: [0.22, 1, 0.36, 1] };

  return (
    <form
      ref={formRef}
      role="search"
      onSubmit={onSubmit}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      autoComplete="off"
      className={`scry-root grid w-full max-w-full min-w-0 justify-items-center gap-3 ${className}`}
    >
      <style>{`
        .scry-root input::-webkit-search-decoration,
        .scry-root input::-webkit-search-cancel-button { -webkit-appearance:none; display:none; }
        .scry-root input::placeholder { color: var(--scry-ghost); opacity: 1; }
      `}</style>

      <div
        ref={seatRef}
        className="relative w-full max-w-full"
        style={{
          maxWidth: h * 5.023,
          height: h,
          perspective: Math.max(h * 9, width * 1.4),
        }}
      >
        {/* Ground shadow: stays flat on the page and only fades in as the field lands */}
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            boxShadow: `0 ${h * 0.13}px ${h * 0.3}px ${h * -0.14}px rgba(0,30,40,.38)`,
          }}
          initial={false}
          animate={{ opacity: open ? 1 : 0 }}
          transition={spring}
        />

        {/* The field: a two-sided panel that flips over its long centre line.
            Its back (tinted in the mark colour) shows first, then it flips
            to the front with the input on it. */}
        {/* Opacity lives on this outer layer: on the 3D layer itself it
            would flatten the flip and show the front face mirrored. */}
        <motion.div
          className="absolute inset-0"
          style={{ perspective: Math.max(h * 9, width * 1.4) }}
          initial={false}
          animate={{ opacity: open ? 1 : 0 }}
          transition={
            reduce
              ? { duration: 0 }
              : open
                ? { duration: duration * 0.18, ease: "easeOut" }
                : {
                    duration: duration * 0.35,
                    ease: "easeIn",
                    delay: duration * 0.45,
                  }
          }
          inert={!open}
        >
          <motion.div
            className="absolute inset-0"
            style={{
              transformOrigin: "50% 50%",
              transformStyle: "preserve-3d",
            }}
            initial={false}
            animate={{ rotateX: open ? 0 : -180 }}
            transition={flipSpring}
          >
            {/* Back face */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background: `linear-gradient(180deg, color-mix(in srgb, ${colors.mark} 82%, white), ${colors.mark})`,
                transform: "rotateX(180deg)",
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
              }}
            />
            {/* Front face */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background: colors.face,
                boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${colors.mark} 14%, transparent)`,
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
              }}
            >
              {/* Light raking across the face as it lands */}
              <motion.span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    "linear-gradient(176deg, rgba(255,255,255,.85) 0%, rgba(255,255,255,.28) 36%, rgba(10,34,56,.05) 64%, rgba(10,34,56,.16) 100%)",
                }}
                initial={false}
                animate={{ opacity: open ? 0 : 1 }}
                transition={flipSpring}
              />
              <label htmlFor={inputId} className="sr-only">
                {label}
              </label>
              <input
                ref={inputRef}
                id={inputId}
                name="q"
                type="search"
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  if (echo) setEcho(null);
                  onQueryChange?.(next);
                }}
                placeholder={placeholder}
                spellCheck={false}
                className="relative h-full w-full rounded-full border-0 bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-inset"
                style={{
                  paddingLeft: h * 0.267,
                  paddingRight: inset * 2.6 + d,
                  fontSize: Math.max(16, h * 0.256),
                  fontWeight: 450,
                  letterSpacing: "-0.01em",
                  color: colors.mark,
                  ["--scry-ghost" as string]: colors.ghost,
                  ["--tw-ring-color" as string]: `color-mix(in srgb, ${colors.mark} 40%, transparent)`,
                }}
              />
            </div>
          </motion.div>
        </motion.div>

        {/* One button, three jobs: open, clear, close */}
        <motion.button
          ref={btnRef}
          type="button"
          onClick={onButton}
          aria-expanded={open}
          aria-controls={inputId}
          aria-label={btnName}
          className="absolute grid cursor-pointer place-items-center rounded-full border-0 p-0 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          style={{
            top: inset,
            right: inset,
            width: d,
            height: d,
            boxShadow: `0 ${h * 0.09}px ${h * 0.2}px ${h * -0.09}px rgba(0,30,40,.42), inset 0 0 0 1px color-mix(in srgb, ${colors.mark} 14%, transparent)`,
            WebkitTapHighlightColor: "transparent",
            ["--tw-ring-color" as string]: colors.mark,
          }}
          initial={false}
          animate={{
            x: open ? 0 : -travel,
            backgroundColor: open ? colors.mark : colors.face,
            color: open ? colors.face : colors.mark,
          }}
          {...(open || reduce ? {} : { whileHover: { scale: 1.12 } })}
          {...(reduce ? {} : { whileTap: { scale: 0.94 } })}
          transition={{
            x: spring,
            scale: reduce
              ? { duration: 0 }
              : { type: "spring", bounce: 0, duration: 0.35 },
            backgroundColor: { duration: duration * 0.5, ease: "easeInOut" },
            color: { duration: duration * 0.5, ease: "easeInOut" },
          }}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.svg
              key={open ? "shut" : "find"}
              aria-hidden
              viewBox="0 0 24 24"
              width={d * 0.5}
              height={d * 0.5}
              fill="none"
              stroke="currentColor"
              strokeWidth={open ? 2.2 : 2}
              strokeLinecap="round"
              initial={{ opacity: 0, rotate: open ? -90 : 90, scale: 0.6 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: open ? 90 : -90, scale: 0.6 }}
              transition={fast}
              style={{ gridArea: "1 / 1" }}
            >
              {open ? (
                <path d="M6.3 6.3 17.7 17.7M17.7 6.3 6.3 17.7" />
              ) : (
                <>
                  <circle cx="10.6" cy="10.6" r="6.4" />
                  <path d="M15.4 15.4 20.2 20.2" />
                </>
              )}
            </motion.svg>
          </AnimatePresence>
        </motion.button>
      </div>

      {showEcho && (
        <p
          className="m-0 min-h-[1.25em] text-[13px]"
          style={{ color: colors.mark, opacity: 0.78 }}
          aria-live="polite"
        >
          <AnimatePresence mode="wait">
            {echo && (
              <motion.span
                key={echo}
                className="inline-block"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={fast}
              >
                Searched for{" "}
                <span className="font-semibold">“{echo}”</span>
              </motion.span>
            )}
          </AnimatePresence>
        </p>
      )}
    </form>
  );
}
