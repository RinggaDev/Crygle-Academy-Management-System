export default function AdmissionsLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Memuat kotak masuk pendaftaran">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-24 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
        <div className="h-24 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
        <div className="h-24 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
        <div className="h-24 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
      </div>
      <div className="h-80 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
    </div>
  );
}
