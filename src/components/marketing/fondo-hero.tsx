"use client";

import Image from "next/image";
import { useState } from "react";

import heroFamilia from "@/assets/images/hero-familia.webp";

/**
 * Foto de la portada. Mientras descarga se ve su versión difuminada y, al
 * terminar, la nítida entra con un fundido en vez de cambiar de golpe.
 */
export function FondoHero() {
  const [cargada, setCargada] = useState(false);

  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0 scale-110 bg-cover bg-[center_top] blur-xl lg:bg-[right_top]"
        style={{ backgroundImage: `url(${heroFamilia.blurDataURL})` }}
      />
      <Image
        src={heroFamilia}
        alt="Familia sonriente que recuperó su libertad financiera"
        fill
        priority
        sizes="100vw"
        onLoad={() => setCargada(true)}
        data-imagen-suave=""
        data-cargada={cargada ? "" : undefined}
        className="object-cover object-[center_top] lg:object-[right_top]"
      />
    </>
  );
}
