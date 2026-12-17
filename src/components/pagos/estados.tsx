import {
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleSlash,
  Clock,
  type LucideIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { EstadoCuenta, EstadoCuota } from "@/lib/pagos/calculo";
import { cn } from "cn";

type Tono = "neutral" | "info" | "warning" | "success" | "danger";

const ESTILOS_TONO: Record<Tono, string> = {
  neutral: "border-border bg-secondary text-secondary-foreground",
  info: "border-primary/20 bg-info-soft text-info",
  warning: "border-warning/25 bg-warning-soft text-warning",
  success: "border-success/25 bg-success-soft text-success",
  danger: "border-destructive/20 bg-danger-soft text-destructive",
};

/** Estados de la columna «Estado» del Excel (Al día, Próximo a vencer, En mora) y los del plan. */
export const INFO_ESTADO_CUENTA: Record<
  EstadoCuenta,
  { etiqueta: string; tono: Tono; Icono: LucideIcon; descripcionCliente: string }
> = {
  al_dia: {
    etiqueta: "Al día",
    tono: "success",
    Icono: CircleCheck,
    descripcionCliente: "Tus pagos están al día. ¡Gracias!",
  },
  proximo_a_vencer: {
    etiqueta: "Próximo a vencer",
    tono: "warning",
    Icono: Clock,
    descripcionCliente: "Se acerca la fecha de tu próxima cuota.",
  },
  en_mora: {
    etiqueta: "En mora",
    tono: "danger",
    Icono: CircleAlert,
    descripcionCliente: "Tienes cuotas vencidas. Ponte al día para continuar sin contratiempos.",
  },
  pagado: {
    etiqueta: "Pagado",
    tono: "info",
    Icono: BadgeCheck,
    descripcionCliente: "Completaste el pago de tus honorarios.",
  },
  cancelado: {
    etiqueta: "Cancelado",
    tono: "neutral",
    Icono: CircleSlash,
    descripcionCliente: "Este plan de pagos está cancelado.",
  },
};

export const INFO_ESTADO_CUOTA: Record<
  EstadoCuota,
  { etiqueta: string; tono: Tono; Icono: LucideIcon }
> = {
  pagada: { etiqueta: "Pagada", tono: "success", Icono: CircleCheck },
  parcial: { etiqueta: "Abono parcial", tono: "info", Icono: CircleDot },
  pendiente: { etiqueta: "Pendiente", tono: "neutral", Icono: CircleDashed },
  vencida: { etiqueta: "Vencida", tono: "danger", Icono: CircleAlert },
};

function Pastilla({
  etiqueta,
  tono,
  Icono,
  className,
}: {
  etiqueta: string;
  tono: Tono;
  Icono: LucideIcon;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        ESTILOS_TONO[tono],
        className,
      )}
    >
      <Icono aria-hidden className="size-3.5 shrink-0" />
      {etiqueta}
    </span>
  );
}

/** Estado de la cuenta de un cliente, con icono y texto (nunca solo color). */
export function EstadoCuentaBadge({
  estado,
  className,
}: {
  estado: EstadoCuenta;
  className?: string;
}) {
  return <Pastilla {...INFO_ESTADO_CUENTA[estado]} className={className} />;
}

/** Cliente que todavía no tiene plan de pagos. */
export function SinPlanBadge({ className }: { className?: string }) {
  return <Pastilla etiqueta="Sin plan" tono="neutral" Icono={CircleDashed} className={className} />;
}

export function EstadoCuotaBadge({
  estado,
  className,
}: {
  estado: EstadoCuota;
  className?: string;
}) {
  return <Pastilla {...INFO_ESTADO_CUOTA[estado]} className={className} />;
}

/** Aviso del panel cuando la migración del módulo aún no está aplicada. */
export function AvisoMigracionPagos({ mensaje }: { mensaje: string }) {
  return (
    <Alert className="border-warning/30 bg-warning-soft">
      <CircleAlert className="text-warning" />
      <AlertTitle className="text-warning">Módulo de pagos sin activar</AlertTitle>
      <AlertDescription>{mensaje}</AlertDescription>
    </Alert>
  );
}

/** «Vence hoy», «Vence en 3 días», «Venció hace 12 días». */
export function textoDiasParaVencer(dias: number): string {
  if (dias === 0) return "Vence hoy";
  if (dias === 1) return "Vence mañana";
  if (dias > 1) return `Vence en ${dias} días`;
  if (dias === -1) return "Venció ayer";
  return `Venció hace ${Math.abs(dias)} días`;
}
