"use client";
import { useEffect, useRef, useState } from "react";
import { decode } from "blurhash";
import { cn } from "@/lib/utils";

/** Image with a blurhash placeholder painted on a tiny canvas while the real image loads. */
export function BlurImage({ src, blurhash, alt, className, sizes, priority }: { src: string | null | undefined; blurhash: string | null | undefined; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!blurhash || !canvas.current) return;
    try {
      const px = decode(blurhash, 32, 24);
      const ctx = canvas.current.getContext("2d");
      if (!ctx) return;
      const img = ctx.createImageData(32, 24);
      img.data.set(px);
      ctx.putImageData(img, 0, 0);
    } catch {
      /* invalid hash */
    }
  }, [blurhash]);
  return (
    <div className={cn("relative overflow-hidden bg-surface-3", className)}>
      {blurhash && <canvas ref={canvas} width={32} height={24} className={cn("absolute inset-0 size-full transition-opacity duration-500", loaded && "opacity-0")} aria-hidden />}
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} sizes={sizes} loading={priority ? "eager" : "lazy"} decoding="async" onLoad={() => setLoaded(true)} className={cn("absolute inset-0 size-full object-cover transition-opacity duration-500", loaded ? "opacity-100" : "opacity-0")} />
      )}
    </div>
  );
}
