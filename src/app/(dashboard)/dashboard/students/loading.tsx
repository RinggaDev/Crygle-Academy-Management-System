export default function StudentsLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Memuat data siswa">
      <div className="h-16 animate-pulse rounded-xl bg-white border border-[#e9ebf0]" />
      <div className="h-96 animate-pulse rounded-xl bg-white border border-[#e9ebf0]" />
    </div>
  );
}
