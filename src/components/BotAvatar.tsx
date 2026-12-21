import { useState } from "react";

interface BotAvatarProps {
  size?: number;
  className?: string;
  alt?: string;
  decorative?: boolean;
}

/**
 * Renders /bot-avatar.png as the primary Rafeeq avatar,
 * falling back seamlessly to /bot-avatar.svg if the PNG is missing.
 */
export function BotAvatar({
  size = 34,
  className = "",
  alt = "رفيق Rafeeq",
  decorative = false,
}: BotAvatarProps) {
  const [src, setSrc] = useState<string>("/bot-avatar.png");

  return (
    <img
      src={src}
      alt={decorative ? "" : alt}
      width={size}
      height={size}
      className={className}
      aria-hidden={decorative || undefined}
      referrerPolicy="no-referrer"
      onError={() => {
        if (src !== "/bot-avatar.svg") {
          setSrc("/bot-avatar.svg");
        }
      }}
    />
  );
}
