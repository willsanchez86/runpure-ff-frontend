"use client";
/** Player avatar (player spec §6.1, tracker F04): the nflverse headshot through
 * the Next.js image optimizer, over an initials disc that shows until the photo
 * loads, when there is none, when its host isn't allowed, and after a load error. */
import Image from "next/image";
import { useState } from "react";
import { allowedHeadshot } from "@/lib/headshots";
import styles from "./players.module.css";

/** A stable 0–359 hue from a player id (nflverse ids like "00-0033873" aren't numbers). */
export function avatarHue(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}

/** Up to two initials from a display name. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Round player avatar: photo when available, initials otherwise. Decorative (the name is always beside it). */
export function Avatar({
  name,
  id,
  size = 28,
  headshotUrl = null,
}: {
  name: string;
  id: string;
  size?: number;
  headshotUrl?: string | null;
}) {
  const src = allowedHeadshot(headshotUrl);
  // remembers which URL failed, so a new player's photo is tried afresh
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hue = avatarHue(id);
  return (
    <span
      className={styles.av}
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: size * 0.39,
        background: `linear-gradient(140deg, hsl(${String(hue)} 45% 62%), hsl(${String(hue)} 40% 44%))`,
      }}
    >
      {initialsOf(name)}
      {src !== null && src !== failedSrc && (
        <Image
          className={styles.avImg}
          src={src}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => {
            setFailedSrc(src);
          }}
        />
      )}
    </span>
  );
}
