import { Skeleton } from "@/components/ui/skeleton";

export default function CargandoPortal() {
  return (
    <div aria-busy aria-label="Cargando">
      <div className="-mx-4 mb-6 border-b border-primary/10 bg-surface-blue px-4 py-5 lg:-mx-8 lg:px-8">
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="mt-2 h-5 w-96 max-w-full" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-40 rounded-2xl" />
        <div className="grid gap-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
