export default function TeachingMonitorLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Memuat pemantauan mentor">
      <div className="h-24 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
      <div className="h-72 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
    </div>
  );
}
