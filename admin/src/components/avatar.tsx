"use client";

import { useEffect, useState } from "react";
import { photoSrc } from "@/lib/format";

// A wrestler is recognised by the photo first. No photo: the grey figure from the design.
export function Avatar({ photo, size = 60, ring }: { photo: string | null | undefined; size?: number; ring?: "red" | "blue" }) {
  const src = photoSrc(photo);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!failed) return;
    const retry = () => setFailed(null);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [failed]);
  return (
    <span className={`avatar${ring ? ` ring-${ring}` : ""}`} style={{ width: size, height: size }}>
      {src && failed !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading={size < 100 ? "lazy" : undefined} onError={() => setFailed(src)} />
      ) : (
        <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 100 100">
          <circle cx="50" cy="40" r="18" fill="#8A91AE" />
          <path d="M12 100c2-26 18-36 38-36s36 10 38 36z" fill="#8A91AE" />
        </svg>
      )}
    </span>
  );
}
