export default function ScheduleLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Memuat jadwal kelas">
      <div className="h-24 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
      <div className="h-16 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
      <div className="h-96 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
    </div>
  );
}
