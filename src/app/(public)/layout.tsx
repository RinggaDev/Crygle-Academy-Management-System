import Image from "next/image";

// Standalone public layout: completely isolated from (dashboard), auth, and session code.
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className=" flex min-h-screen flex-col bg-[#f7f8fa] text-[#20232c]">
      <header className="border-b border-[#e9ebf0] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4 sm:px-8">
          <Image
            src="/crygle-academy.svg"
            alt="Crygle Academy"
            width={165}
            height={49}
            priority
          />
          <span className="inline-flex items-center rounded-md bg-[#f0f5fa] px-2.5 py-1 text-[11px] font-medium text-[#235F9C]">
            Pendaftaran Siswa Baru
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 sm:px-8 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-[#e9ebf0] bg-white py-5">
        <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-2 px-5 text-[11px] text-[#727886] sm:flex-row sm:px-8">
          <span>Crygle Academy &middot; Ruang tumbuh untuk kursus Anda.</span>
          <span>Illustration &middot; UI/UX Design &middot; Web Programming &middot; 3D Design</span>
        </div>
      </footer>
    </div>
  );
}
