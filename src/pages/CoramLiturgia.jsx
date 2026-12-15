import React from "react";
import { useWarsawDay } from "@/components/exmortis/cisza2/ciszaData";
import { Back, CiszaPage, Head } from "@/components/exmortis/cisza2/ui";
import Liturgia from "@/components/exmortis/cisza2/Liturgia";
import { usePageMeta } from "@/lib/usePageMeta";

export default function CoramLiturgia() {
  const day = useWarsawDay();
  usePageMeta({ canonical: "/cisza/coram-deo/liturgia" });

  return (
    <CiszaPage>
      <Back to="/cisza/coram-deo#dzisiaj" label="Wróć do Coram Deo" />
      <Head eyebrow="Coram Deo" title="Ewangelia i liturgia dnia" />
      <div className="rounded-[var(--exm-r-card)] border border-exm-line bg-exm-surface p-5 sm:p-7">
        <Liturgia day={day} />
      </div>
    </CiszaPage>
  );
}
