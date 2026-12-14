// Plik do pobrania pod lekcją kursu (14.12.2026): PDF dostaje osobistą kopię ze znakiem wodnym
// (ten sam standard co e-booki: e-mail, numer dostępu, licencja, znak na każdej stronie).
// Inne formaty: bez znaku wodnego — pobranie nadal sprawdzane na serwerze, komunikat mówi wprost o ograniczeniu.
// Kopia jest zapamiętana (License, order_id = „L:lekcja:indeks”) i tworzona ponownie tylko przy zmianie pliku
// albo wersji oznaczeń (WM_VERSION).
// Typ pliku sprawdzamy z zawartości, nie z nazwy: pliki wgrywane w panelu często nie mają rozszerzenia .pdf
// ani w nazwie, ani w URI (np. „Karta pracy”), a mimo to są PDF-em.
import { personalizePdf, newLicenseId, WM_VERSION } from "./pdfLicense.ts";

const pdfByName = (uri: string, name: string) =>
  /\.pdf(\?|$)/i.test(String(name || "")) || /\.pdf(\?|$)/i.test(String(uri || ""));

// Nagłówek każdego PDF-a to „%PDF-”. Sprawdzamy pierwsze bajty — rozszerzenie bywa mylące w obie strony.
const isPdfBytes = (b: Uint8Array) =>
  !!b && b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d;

const safeName = (s: string) =>
  String(s || "plik").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l")
    .replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_|_$/g, "") || "plik";

async function sign(sr: any, uri: string, expires_in: number) {
  const { signed_url } = await sr.integrations.Core.CreateFileSignedUrl({ file_uri: uri, expires_in });
  return signed_url;
}

// Rzeczywisty typ: szybka ścieżka po nazwie, potem Content-Type, na końcu pierwsze bajty pliku.
async function looksPdf(sr: any, uri: string, name: string) {
  if (pdfByName(uri, name)) return true;
  let url = "";
  try {
    url = await sign(sr, uri, 60);
    const head = await fetch(url, { method: "HEAD" });
    if (head.ok && /pdf/i.test(head.headers.get("content-type") || "")) return true;
  } catch { /* brak HEAD — sprawdzamy bajty */ }
  try {
    url = url || await sign(sr, uri, 60);
    const r = await fetch(url, { headers: { Range: "bytes=0-4" } });
    if (!r.ok) return false;
    return isPdfBytes(new Uint8Array(await r.arrayBuffer()));
  } catch { return false; }
}

export async function courseFileResponse(base44: any, o: {
  access: any; lesson: any; index: number; uri: string; name?: string; ip: string; email: string;
}) {
  const { access: a, lesson, index, uri, ip, email } = o;
  const sr = base44.asServiceRole;
  const label = String(o.name || lesson.title || "plik");

  // Pobranie bez znaku wodnego (inny format albo plik, który PDF-em nie jest) — zawsze podpisany, krótki link.
  const plain = async (note?: string) => {
    const { signed_url } = await sr.integrations.Core.CreateFileSignedUrl({ file_uri: uri, expires_in: 300 });
    return Response.json({
      url: signed_url,
      name: label,
      watermarked: false,
      ...(note ? { note } : {}),
    });
  };

  if (!(await looksPdf(sr, uri, label))) {
    return plain("Ten format nie ma znaku wodnego — pobranie jest sprawdzane na serwerze, ale pliku nie da się oznaczyć.");
  }

  const marker = `L:${lesson.id}:${index}`;
  const srcKey = `${uri}#${WM_VERSION}`;
  let lic = (await sr.entities.License.filter({ access_id: a.id, order_id: marker }))[0];
  if (!lic || lic.source_uri !== srcKey || !lic.file_uri) {
    const orig = new Uint8Array(await (await fetch(await sign(sr, uri, 120))).arrayBuffer());
    // Plik zapowiedziany jako PDF, a nim nie jest: nie oddajemy oryginału w zamian za kopię ze znakiem wodnym.
    if (!isPdfBytes(orig)) return Response.json({ error: "Ten plik jest uszkodzony albo nie jest PDF-em." }, { status: 422 });
    const licenseId = lic?.license_id || newLicenseId();
    // Błąd personalizacji przerywa pobranie (obsługa zwraca 500) — oryginał nigdy nie wychodzi w zamian.
    const out = await personalizePdf(orig, {
      email: a.user_email,
      orderNo: `K-${a.id.slice(-6).toUpperCase()}`,
      licenseId,
      title: lesson.title,
      date: new Date().toISOString().slice(0, 10),
    });
    const { file_uri } = await sr.integrations.Core.UploadPrivateFile({
      file: new File([out], `${crypto.randomUUID()}.pdf`, { type: "application/pdf" }),
    });
    const data = {
      license_id: licenseId, access_id: a.id, user_email: a.user_email, product_id: a.product_id,
      product_name: `Kurs: ${lesson.title}`, order_id: marker, file_uri, source_uri: srcKey,
    };
    if (lic) { await sr.entities.License.update(lic.id, data); lic = { ...lic, ...data }; }
    else lic = await sr.entities.License.create({ ...data, downloads: 0 });
  }
  await sr.entities.License.update(lic.id, { downloads: (lic.downloads || 0) + 1 });
  await sr.entities.SecurityLog.create({ type: "pdf", user_email: email, ip, details: `Kurs: ${lesson.title} · ${lic.license_id}` });
  const { signed_url } = await sr.integrations.Core.CreateFileSignedUrl({ file_uri: lic.file_uri, expires_in: 600 });
  return Response.json({
    url: signed_url,
    name: `${safeName(label).replace(/\.pdf$/i, "")}_exmortis_${a.id.slice(-6).toUpperCase()}.pdf`,
    watermarked: true,
  });
}