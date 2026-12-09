export default function DashboardLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Memuat ringkasan">
      <div className="h-44 animate-pulse rounded-[14px] border border-[#e3ecf5] bg-white" />
      <div className="h-32 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
    </div>
  );
}
