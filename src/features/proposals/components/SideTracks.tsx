import type { AdminSide, ReviewSide } from "../proposal.types";

// ─── Review paralel: dua track keputusan independen ──────────────────────────
// Verifikasi administrasi × review ilmiah berjalan paralel; `status` adalah
// agregat turunan dari kombinasi keduanya. Chip ini menampilkan tiap sisi
// secara terpisah agar terlihat mana yang sudah final dan mana yang masih
// menunggu.
//
// Chip yang menandakan "perlu perbaikan" bisa diklik → memunculkan popup
// catatan perbaikan (lihat RevisionModal) agar dosen tahu persis apa yang
// kurang tanpa membuka halaman detail.

const ADMIN_SIDE_CONFIG: Record<
  AdminSide,
  { label: string; className: string; clickable?: boolean }
> = {
  PENDING: {
    label: "Administrasi: Menunggu",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
  NEEDS_RESUBMIT: {
    label: "Administrasi: Perlu Perbaikan",
    className:
      "bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200",
    clickable: true,
  },
  LOLOS: {
    label: "Administrasi: Lolos",
    className: "bg-emerald-100 text-emerald-700 border-emerald-200",
  },
};

const REVIEW_SIDE_CONFIG: Record<
  ReviewSide,
  { label: string; className: string; clickable?: boolean }
> = {
  PENDING: {
    label: "Review: Menunggu",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
  REVISION: {
    label: "Review: Revisi",
    className: "bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200",
    clickable: true,
  },
  APPROVED: {
    label: "Review: Layak Didanai",
    className: "bg-emerald-100 text-emerald-700 border-emerald-200",
  },
  REJECTED: {
    label: "Review: Tidak Layak",
    className: "bg-red-100 text-red-700 border-red-200",
  },
};

export default function SideTracks({
  adminSide,
  reviewSide,
  onAdminClick,
  onReviewClick,
}: {
  adminSide?: AdminSide;
  reviewSide?: ReviewSide;
  /** Dipanggil saat chip "Administrasi: Perlu Perbaikan" diklik. */
  onAdminClick?: () => void;
  /** Dipanggil saat chip "Review: Revisi" diklik. */
  onReviewClick?: () => void;
}) {
  if (!adminSide && !reviewSide) return null;

  const renderChip = (
    key: string,
    config: { label: string; className: string; clickable?: boolean },
    onClick?: () => void,
  ) => {
    const clickable = Boolean(config.clickable && onClick);

    return (
      <span
        key={key}
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        aria-label={clickable ? "Lihat catatan perbaikan" : undefined}
        title={clickable ? "Klik untuk melihat catatan perbaikan" : undefined}
        onClick={clickable ? onClick : undefined}
        onKeyDown={
          clickable
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onClick?.();
                }
              }
            : undefined
        }
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
          config.className
        } ${clickable ? "cursor-pointer transition-colors" : ""}`}
      >
        {config.label}
      </span>
    );
  };

  return (
    <div
      className="flex flex-wrap gap-2"
      data-testid="side-tracks"
      aria-label="Progress verifikasi administrasi dan review ilmiah"
    >
      {adminSide &&
        renderChip("admin", ADMIN_SIDE_CONFIG[adminSide], onAdminClick)}
      {reviewSide &&
        renderChip("review", REVIEW_SIDE_CONFIG[reviewSide], onReviewClick)}
    </div>
  );
}
