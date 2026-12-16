// ─── Parser catatan review (notes ter-serialize) ────────────────────────────
// Form reviewer menyimpan seluruh catatan dalam satu kolom `notes` dengan
// separator section (lihat serializeNotes di ReviewDetailPage.tsx):
//
//   --- CATATAN INDIKATOR ---
//   Perumusan Masalah: ...
//   Tinjauan Pustaka: ...
//   Metode Penelitian: ...
//   Kelayakan Anggaran: ...
//   Luaran & Kontribusi: ...
//   --- KEPUTUSAN OPTION ---
//   REVISION_MINOR
//   --- CATATAN TAMBAHAN REVIEWER ---
//   ...
//
// Util ini memecahnya kembali menjadi bagian terpisah agar bisa dirender
// per blok (popup catatan perbaikan, halaman detail, dsb).
//
// Catatan: parser lama di ReviewDetailPage / ProposalDetail /
// ProposalDetailPopup / CatatanReviewerView memakai regex per baris sehingga
// komentar multi-baris terpotong di baris pertama. Versi ini memotong di
// label berikutnya, jadi komentar multi-baris utuh.

export interface ParsedReviewNotes {
  comments: {
    perumusan: string;
    tinjauan: string;
    metode: string;
    anggaran: string;
    luaran: string;
  };
  decisionOpt: string;
  generalNotes: string;
}

/** Urutan label persis seperti yang ditulis serializeNotes. */
const INDICATOR_LABELS = [
  "Perumusan Masalah",
  "Tinjauan Pustaka",
  "Metode Penelitian",
  "Kelayakan Anggaran",
  "Luaran & Kontribusi",
] as const;

const SECTION_PATTERN =
  /^--- (CATATAN INDIKATOR|KEPUTUSAN OPTION|CATATAN TAMBAHAN REVIEWER) ---$/m;

const EMPTY: ParsedReviewNotes = {
  comments: {
    perumusan: "",
    tinjauan: "",
    metode: "",
    anggaran: "",
    luaran: "",
  },
  decisionOpt: "",
  generalNotes: "",
};

/** Ambil nilai tiap label dari isi section — potong di label berikutnya. */
const pickIndicators = (content: string) => {
  const comments = { ...EMPTY.comments };

  INDICATOR_LABELS.forEach((label, index) => {
    const marker = `${label}:`;
    const start = content.indexOf(marker);
    if (start === -1) return;

    const from = start + marker.length;
    const nextLabel = INDICATOR_LABELS[index + 1];
    const nextMarker = nextLabel ? `${nextLabel}:` : null;
    const to = nextMarker ? content.indexOf(nextMarker, from) : -1;

    const value = content.slice(from, to === -1 ? content.length : to).trim();
    // "-" adalah placeholder "tidak diisi" dari serializeNotes
    comments[
      (["perumusan", "tinjauan", "metode", "anggaran", "luaran"] as const)[
        index
      ]
    ] = value === "-" ? "" : value;
  });

  return comments;
};

/**
 * Parse string `notes` hasil serializeNotes menjadi bagian-bagian terpisah.
 * Bila format tidak dikenal, seluruh teks dianggap catatan umum (fallback
 * sama dengan parser yang sudah ada).
 */
export const parseReviewNotes = (
  serialized?: string | null,
): ParsedReviewNotes => {
  if (!serialized || !serialized.trim()) return { ...EMPTY, comments: { ...EMPTY.comments } };

  const parts = serialized.split(SECTION_PATTERN);

  // Tidak ada section sama sekali → perlakukan sebagai catatan bebas
  if (parts.length <= 1) {
    return {
      ...EMPTY,
      comments: { ...EMPTY.comments },
      generalNotes: serialized.trim(),
    };
  }

  const result: ParsedReviewNotes = {
    comments: { ...EMPTY.comments },
    decisionOpt: "",
    generalNotes: "",
  };

  for (let i = 1; i < parts.length; i += 2) {
    const sectionName = parts[i];
    const sectionContent = parts[i + 1] ? parts[i + 1].trim() : "";

    if (sectionName === "CATATAN INDIKATOR") {
      result.comments = pickIndicators(sectionContent);
    } else if (sectionName === "KEPUTUSAN OPTION") {
      result.decisionOpt = sectionContent;
    } else if (sectionName === "CATATAN TAMBAHAN REVIEWER") {
      result.generalNotes = sectionContent;
    }
  }

  return result;
};

type IndicatorKey = keyof ParsedReviewNotes["comments"];

/** Daftar catatan per aspek siap render — hanya yang terisi. */
export const getFilledIndicatorComments = (
  parsed: ParsedReviewNotes,
): Array<{ key: IndicatorKey; label: string; text: string }> => {
  const all: Array<{ key: IndicatorKey; label: string; text: string }> = [
    { key: "perumusan", label: "Perumusan Masalah", text: parsed.comments.perumusan },
    { key: "tinjauan", label: "Tinjauan Pustaka", text: parsed.comments.tinjauan },
    { key: "metode", label: "Metode Penelitian", text: parsed.comments.metode },
    { key: "anggaran", label: "Kelayakan Anggaran", text: parsed.comments.anggaran },
    { key: "luaran", label: "Luaran & Kontribusi", text: parsed.comments.luaran },
  ];
  return all.filter((item) => item.text.trim().length > 0);
};
