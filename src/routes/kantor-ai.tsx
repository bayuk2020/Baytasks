import { createFileRoute } from "@tanstack/react-router";
import { MuseOffice } from "@/lib/kantorAi/MuseOffice";

export const Route = createFileRoute("/kantor-ai")({
  head: () => ({
    meta: [
      { title: "Kantor AI — BayTasks" },
      { name: "description", content: "Tugas, hasil kerja, dan keputusan tim Muse." },
    ],
  }),
  component: MuseOffice,
});
