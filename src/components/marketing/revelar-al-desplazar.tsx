"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Escalón entre elementos que entran a la vez (una fila de tarjetas). */
const ESCALON_MS = 90;
const RETRASO_MAXIMO_MS = 360;

/**
 * Revela con un fundido suave cada elemento marcado con `data-aparecer` cuando
 * entra en pantalla (los estilos están en `globals.css`). Un solo observador
 * para toda la página; cada elemento aparece una vez y deja de observarse, así
 * que nada vuelve a ocultarse al subir.
 */
export function RevelarAlDesplazar() {
  const ruta = usePathname();

  useEffect(() => {
    const pendientes = document.querySelectorAll<HTMLElement>(
      "[data-aparecer]:not([data-visible])",
    );
    if (pendientes.length === 0) return;

    const observador = new IntersectionObserver(
      (entradas) => {
        // Las entradas llegan en el orden del documento: las que entran juntas
        // se escalonan de izquierda a derecha y de arriba abajo.
        let orden = 0;
        for (const entrada of entradas) {
          if (!entrada.isIntersecting) continue;
          const elemento = entrada.target as HTMLElement;
          const retraso = Math.min(orden * ESCALON_MS, RETRASO_MAXIMO_MS);
          elemento.style.setProperty("--aparecer-retraso", `${retraso}ms`);
          elemento.dataset.visible = "";
          observador.unobserve(elemento);
          orden += 1;
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );

    for (const elemento of pendientes) observador.observe(elemento);
    return () => observador.disconnect();
  }, [ruta]);

  return null;
}
