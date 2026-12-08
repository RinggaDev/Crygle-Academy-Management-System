export default function PaymentsLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Memuat data pembayaran">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="h-28 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
        <div className="h-28 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
        <div className="h-28 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
        <div className="h-28 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
      </div>
      <div className="h-96 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
    </div>
  );
}
