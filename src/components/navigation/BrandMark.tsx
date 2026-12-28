import * as React from "react";
import Image from "next/image";

export function BrandMark({ size = 33 }: { size?: number }) {
  return (
    <Image
      src="/images/logo.png"
      alt=""
      width={size}
      height={size}
      priority
      className="shrink-0 rounded-[9px] object-contain select-none"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
