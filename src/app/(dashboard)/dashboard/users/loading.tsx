export default function UsersLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Memuat pengguna dan peran">
      <div className="h-20 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
      <div className="h-72 animate-pulse rounded-xl border border-[#e9ebf0] bg-white" />
    </div>
  );
}
