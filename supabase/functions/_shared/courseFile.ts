// Plik do pobrania pod lekcją kursu (14.12.2026): PDF dostaje osobistą kopię ze znakiem wodnym
// (ten sam standard co e-booki: e-mail, numer dostępu, licencja, znak na każdej stronie).
// Inne formaty: bez znaku wodnego — pobranie nadal sprawdzane na serwerze, komunikat mówi wprost o ograniczeniu.
// Kopia jest zapamiętana (License, order_id = „L:lekcja:indeks”) i tworzona ponownie tylko przy zmianie pliku
// albo wersji oznaczeń (WM_VERSION).
import { personalizePdf, newLicenseId, WM_VERSION } from "./pdfLicense.ts";

const isPdf = (uri: string, name: string) =>
  /\.pdf(\?|$)/i.test(String(name || "")) || /\.pdf(\?|$)/i.test(String(uri || ""));

const safeName = (s: string) =>
  String(s || "plik").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l")
    .replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_|_$/g, "") || "plik";

export async function courseFileResponse(base44: any, o: {
  access: any; lesson: any; index: number; uri: string; name?: string; ip: string; email: string;
}) {
  const { access: a, lesson, index, uri, ip, email } = o;
  const sr = base44.asServiceRole;
  const label = String(o.name || lesson.title || "plik");

  if (!isPdf(uri, label)) {
    const { signed_url } = await sr.integrations.Core.CreateFileSignedUrl({ file_uri: uri, expires_in: 300 });
    return Response.json({
      url: signed_url,
      name: label,
      watermarked: false,
      note: "Ten format nie ma znaku wodnego — pobranie jest sprawdzane na serwerze, ale pliku nie da się oznaczyć.",
    });
  }

  const marker = `L:${lesson.id}:${index}`;
  const srcKey = `${uri}#${WM_VERSION}`;
  let lic = (await sr.entities.License.filter({ access_id: a.id, order_id: marker }))[0];
  if (!lic || lic.source_uri !== srcKey || !lic.file_uri) {
    const { signed_url } = await sr.integrations.Core.CreateFileSignedUrl({ file_uri: uri, expires_in: 120 });
    const orig = new Uint8Array(await (await fetch(signed_url)).arrayBuffer());
    const licenseId = lic?.license_id || newLicenseId();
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