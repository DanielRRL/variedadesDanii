export function SkeletonRail() {
  return (
    <section className="product-rail space-y-3" aria-label="Cargando productos">
      <div className="product-rail__header px-4 sm:px-6">
        <div className="space-y-1">
          <div className="h-3 w-20 rounded bg-slate-200 animate-pulse" />
          <div className="h-5 w-40 rounded bg-slate-200 animate-pulse" />
        </div>
      </div>
      <div className="flex gap-4 px-4 sm:px-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="shrink-0 rounded-xl bg-slate-200 animate-pulse" style={{ width: 204, height: 290 }} />
        ))}
      </div>
    </section>
  );
}
