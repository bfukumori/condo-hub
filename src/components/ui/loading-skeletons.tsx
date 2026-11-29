export function BoardSkeleton() {
  return (
    <div
      role="status"
      className="space-y-4 animate-pulse"
      aria-busy="true"
      aria-label="Carregando conteúdo"
    >
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <div className="h-5 w-36 rounded-lg bg-slate-200" />
          <div className="h-3 w-48 rounded-md bg-slate-100" />
        </div>
        <div className="h-9 w-24 rounded-xl bg-slate-200" />
      </div>

      <div className="h-10 w-full rounded-xl bg-slate-100" />

      <div className="space-y-3">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="flex gap-2">
              <div className="h-5 w-20 rounded-full bg-slate-200" />
              <div className="h-5 w-16 rounded-full bg-slate-100" />
            </div>
            <div className="h-4 w-3/4 rounded-md bg-slate-200" />
            <div className="h-3 w-full rounded-md bg-slate-100" />
            <div className="h-9 w-full rounded-xl bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div
      role="status"
      className="space-y-5 animate-pulse"
      aria-busy="true"
      aria-label="Carregando perfil"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="h-12 w-12 rounded-2xl bg-slate-200" />
        <div className="space-y-1.5">
          <div className="h-4 w-36 rounded-md bg-slate-200" />
          <div className="h-3 w-44 rounded-md bg-slate-100" />
        </div>
      </div>
      <div className="h-40 w-full rounded-2xl border border-slate-200 bg-white" />
      <div className="h-32 w-full rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

export function AdminSkeleton() {
  return (
    <div
      role="status"
      className="space-y-4 animate-pulse"
      aria-busy="true"
      aria-label="Carregando painel"
    >
      <div className="h-10 w-full rounded-xl bg-slate-100" />
      <div className="h-28 w-full rounded-2xl bg-slate-100" />
      <div className="h-32 w-full rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

export function AppGateSkeleton() {
  return (
    <div className="flex flex-1 flex-col animate-pulse" aria-busy="true">
      <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3">
        <div className="h-8 w-8 rounded-xl bg-slate-200" />
        <div className="space-y-1">
          <div className="h-3.5 w-32 rounded-md bg-slate-200" />
          <div className="h-2.5 w-20 rounded-md bg-slate-100" />
        </div>
      </div>
      <div className="flex-1 p-4">
        <BoardSkeleton />
      </div>
    </div>
  );
}
