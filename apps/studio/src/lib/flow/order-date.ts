/**
 * Helper tanggal order masuk ("order date").
 *
 * Aturan:
 * - `orderDate` disimpan sebagai string `YYYY-MM-DD` (sama seperti `dueDate`).
 * - Jika user tidak mengisi, default = HARI INI.
 * - Perhitungan "hari ini" di server memakai zona Asia/Jakarta supaya tidak
 *   bergeser saat server berjalan di UTC.
 */

/** Tanggal hari ini (YYYY-MM-DD) menurut zona waktu Asia/Jakarta. */
export function todayJakartaDate(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    const d = new Date(Date.now() + 7 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }
}

/** Tanggal hari ini (YYYY-MM-DD) menurut jam perangkat (untuk default di UI). */
export function todayLocalDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Normalisasi input tanggal menjadi `YYYY-MM-DD`.
 * Menerima `YYYY-MM-DD` maupun ISO lengkap (`2026-12-12T00:00:00.000Z`).
 * Mengembalikan null bila kosong / tidak valid.
 */
export function normalizeOrderDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;

  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;

  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const probe = new Date(`${iso}T00:00:00Z`);
  if (isNaN(probe.getTime())) return null;
  // Tolak tanggal yang "digulung" Date (mis. 2026-02-31 -> 3 Maret)
  if (probe.toISOString().slice(0, 10) !== iso) return null;

  return iso;
}

/** orderDate yang siap dipakai: nilai valid dari input, atau hari ini. */
export function resolveOrderDate(raw: unknown): string {
  return normalizeOrderDate(raw) || todayJakartaDate();
}

/** Tanggal (YYYY-MM-DD) dari sebuah timestamp, memakai zona waktu Jakarta. */
export function jakartaDateFromTimestamp(ts: string | Date | null | undefined): string | null {
  if (!ts) return null;
  const d = ts instanceof Date ? ts : new Date(ts);
  if (isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
