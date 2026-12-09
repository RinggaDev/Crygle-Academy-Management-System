export default function AuditLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Memuat audit log">
      <div className="h-20 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
      <div className="h-80 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
    </div>
  );
}
