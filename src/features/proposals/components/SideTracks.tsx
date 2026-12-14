import type { AdminSide, ReviewSide } from "../proposal.types";

// ─── Review paralel: dua track keputusan independen ──────────────────────────
// Verifikasi administrasi × review ilmiah berjalan paralel; `status` adalah
// agregat turunan dari kombinasi keduanya. Chip ini menampilkan tiap sisi
// secara terpisah agar terlihat mana yang sudah final dan mana yang masih
// menunggu.

const ADMIN_SIDE_CONFIG: Record<
  AdminSide,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Administrasi: Menunggu",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
  NEEDS_RESUBMIT: {
    label: "Administrasi: Perlu Perbaikan",
    className: "bg-amber-100 text-amber-700 border-amber-200",
  },
  LOLOS: {
    label: "Administrasi: Lolos",
    className: "bg-emerald-100 text-emerald-700 border-emerald-200",
  },
};

const REVIEW_SIDE_CONFIG: Record<
  ReviewSide,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Review: Menunggu",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
  REVISION: {
    label: "Review: Revisi",
    className: "bg-orange-100 text-orange-700 border-orange-200",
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
}: {
  adminSide?: AdminSide;
  reviewSide?: ReviewSide;
}) {
  if (!adminSide && !reviewSide) return null;

  return (
    <div
      className="flex flex-wrap gap-2"
      data-testid="side-tracks"
      aria-label="Progress verifikasi administrasi dan review ilmiah"
    >
      {adminSide && (
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ADMIN_SIDE_CONFIG[adminSide].className}`}
        >
          {ADMIN_SIDE_CONFIG[adminSide].label}
        </span>
      )}
      {reviewSide && (
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${REVIEW_SIDE_CONFIG[reviewSide].className}`}
        >
          {REVIEW_SIDE_CONFIG[reviewSide].label}
        </span>
      )}
    </div>
  );
}
