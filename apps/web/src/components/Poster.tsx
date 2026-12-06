import { useState } from "react";
import { initials } from "../lib/format";

export function Poster({
  title,
  url,
  className = "",
}: {
  title: string;
  url: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-[#20263a] ${className}`}>
      {url && !failed ? (
        <img
          src={url}
          alt={`${title} poster`}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#272144] to-[#142d38] p-3 text-center">
          <span className="text-2xl font-black tracking-tight text-white/60">{initials(title)}</span>
        </div>
      )}
    </div>
  );
}
