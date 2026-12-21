import { useState } from "react";

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Renders /logo.png if present as a user upload override,
 * falling back seamlessly to the local /logo.svg brand mark.
 */
export function BrandLogo({ size = 32, className = "" }: BrandLogoProps) {
  const [src, setSrc] = useState<string>("/logo.png");

  return (
    <img
      src={src}
      alt="LogicArt AI"
      width={size}
      height={size}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => {
        if (src !== "/logo.svg") {
          setSrc("/logo.svg");
        }
      }}
    />
  );
}
