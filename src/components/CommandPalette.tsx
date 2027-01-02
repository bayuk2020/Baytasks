/* eslint-disable prettier/prettier */
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { Search, KanbanSquare, Flame, BookOpen, NotebookPen, ArrowRight, Command, Bot, FolderKanban, Megaphone, Users } from "lucide-react";

type Item = {
  id: string;
  label: string;
  hint?: string;
  category: "Tasks" | "Habits" | "Journal" | "Boards" | "Pages" | "Kantor AI" | "Kantor AI Tasks" | "Projects" | "AI Employees" | "Handbook" | "Pengumuman";
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
};

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { tasks, habits, journals, boards, setActiveBoard } = useStore();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [kantorItems, setKantorItems] = useState<Item[]>([]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const gotoKantor = (detail: { tab: string; employee?: string; taskId?: number }) => () => {
      try { sessionStorage.setItem("kantor-ai-navigate", JSON.stringify(detail)); } catch { /* abaikan */ }
      navigate({ to: "/kantor-ai" as never });
      window.setTimeout(() => window.dispatchEvent(new CustomEvent("kantor-ai-navigate", { detail })), 50);
    };
    const submenus = ["Overview", "AI Employees", "Projects", "Tasks", "Activity", "Company Handbook", "Settings", "Integrasi"];
    const roles: Record<string, [string, string]> = {
      han: ["Han", "Chief of Staff"], yurneth: ["Yurneth", "Co-Chief/Admin"],
      edith: ["Edith", "Sekretaris Chief dan UNIMUS"], clover: ["Clover J", "Developer"],
      ernan: ["Ernan", "Designer"], yutia: ["Yutia", "Content & Marketing"],
      rinne: ["Rinne", "Research & QA"], rihwa: ["Rihwa", "Finance"],
    };
    const list: Item[] = [
      ...submenus.map((tab) => ({
        id: `kantor-sub-${tab}`, label: `Kantor AI ${tab}`, hint: "Submenu Kantor AI",
        category: "Kantor AI" as const, icon: Bot, action: gotoKantor({ tab }),
      })),
      ...Object.entries(roles).map(([id, [label, role]]) => ({
        id: `kantor-emp-${id}`, label, hint: `${role} · AI Employees`,
        category: "AI Employees" as const, icon: Users, action: gotoKantor({ tab: "AI Employees", employee: id }),
      })),
      ...["Sumber kebenaran tunggal", "Routing satu PIC", "Alur status", "Approval hanya Bayu",
        "Done hanya verifikasi non-PIC", "Eskalasi & konteks", "Dispatch & integrasi"].map((judul) => ({
        id: `kantor-hb-${judul}`, label: judul, hint: "Company Handbook",
        category: "Handbook" as const, icon: BookOpen, action: gotoKantor({ tab: "Company Handbook" }),
      })),
    ];
    setKantorItems(list);
    const base = import.meta.env.DEV ? "http://127.0.0.1:8000/api" : "https://api.kabyra.my.id/api";
    const get = async (path: string) => {
      const r = await fetch(base + path, { credentials: "include", cache: "no-store", redirect: "error", headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    void (async () => {
      const extra: Item[] = [];
      try {
        const ov = await get("/kantor-ai/overview");
        for (const t of ov.tasks ?? []) extra.push({
          id: `kantor-task-${t.id}`, label: t.title,
          hint: `${t.coordination_code ?? "Kantor AI"} · ${roles[t.assignee]?.[0] ?? t.assignee ?? "Tanpa PIC"} · ${t.status}`,
          category: "Kantor AI Tasks", icon: KanbanSquare, action: gotoKantor({ tab: "Tasks", taskId: t.id }),
        });
        for (const pr of ov.projects ?? []) extra.push({
          id: `kantor-project-${pr.id}`, label: pr.name, hint: "Project Kantor AI",
          category: "Projects", icon: FolderKanban, action: gotoKantor({ tab: "Projects" }),
        });
        for (const a of ov.announcements ?? []) extra.push({
          id: `kantor-ann-${a.id}`, label: a.title, hint: `Pengumuman · ${roles[a.author]?.[0] ?? a.author ?? ""} ${a.body ?? ""}`.slice(0, 160),
          category: "Pengumuman", icon: Megaphone, action: gotoKantor({ tab: "Activity" }),
        });
      } catch { /* submenu/employee/handbook statis tetap tampil */ }
      try {
        const ann = await get("/kantor-ai/announcements");
        for (const a of ann.announcements ?? ann.data ?? []) {
          if (!extra.some((x) => x.id === `kantor-ann-${a.id}`)) extra.push({
            id: `kantor-ann-${a.id}`, label: a.title, hint: `Pengumuman · ${a.body ?? ""}`.slice(0, 160),
            category: "Pengumuman", icon: Megaphone, action: gotoKantor({ tab: "Activity" }),
          });
        }
      } catch { /* pengumuman dari overview bila ada */ }
      try {
        const hb = await get("/kantor-ai/handbook");
        const title = hb.handbook?.title;
        if (title) extra.push({
          id: "kantor-handbook-live", label: title,
          hint: `Company Handbook · ${(hb.handbook?.lines ?? []).join(" ")}`.slice(0, 200),
          category: "Handbook", icon: BookOpen, action: gotoKantor({ tab: "Company Handbook" }),
        });
      } catch { /* handbook statis tetap tampil */ }
      if (alive && extra.length) setKantorItems([...list, ...extra]);
    })();
    return () => { alive = false; };
  }, [open, navigate]);

  useEffect(() => {
    if (open) { setQ(""); setActive(0); }
  }, [open]);

  const items: Item[] = useMemo(() => {
    const list: Item[] = [];
    for (const t of tasks) {
      list.push({
        id: `t-${t.id}`, label: t.title,
        hint: `${t.column.replace("_", " ")} · ${t.priority}`,
        category: "Tasks", icon: KanbanSquare,
        action: () => { setActiveBoard(t.boardId); navigate({ to: "/board" }); },
      });
    }
    for (const h of habits.filter((x) => !x.archived)) {
      list.push({
        id: `h-${h.id}`, label: h.title, hint: `${h.emoji} ${h.frequency}`,
        category: "Habits", icon: Flame,
        action: () => navigate({ to: "/habits" }),
      });
    }
    for (const j of journals) {
      list.push({
        id: `j-${j.id}`, label: j.title || "Untitled entry",
        hint: j.tags.map((t) => `#${t}`).join(" ") || "journal",
        category: "Journal", icon: NotebookPen,
        action: () => navigate({ to: "/journal" }),
      });
    }
    for (const b of boards) {
      list.push({
        id: `b-${b.id}`, label: b.name, hint: `${b.emoji} board`,
        category: "Boards", icon: KanbanSquare,
        action: () => { setActiveBoard(b.id); navigate({ to: "/board" }); },
      });
    }
    const pages: Array<[string, string, Item["category"]]> = [
      ["/", "Dashboard", "Pages"],
      ["/board", "Boards", "Pages"],
      ["/habits", "Habits", "Pages"],
      ["/journal", "Journal", "Pages"],
      ["/calendar", "Calendar", "Pages"],
      ["/pomodoro", "Pomodoro", "Pages"],
      ["/analytics", "Analytics", "Pages"],
      ["/settings", "Settings", "Pages"],
      ["/kantor-ai", "Kantor AI", "Pages"],
    ];
    for (const [to, label] of pages) {
      list.push({
        id: `p-${to}`, label, hint: to, category: "Pages", icon: BookOpen,
        action: () => navigate({ to: to as never }),
      });
    }
    return [...kantorItems, ...list];
  }, [tasks, habits, journals, boards, navigate, setActiveBoard, kantorItems]);

  const filtered = useMemo(() => {
    const needle = q.toLowerCase().trim();
    if (!needle) return items.slice(0, 30);
    return items.filter((i) =>
      i.label.toLowerCase().includes(needle) || i.hint?.toLowerCase().includes(needle)
    ).slice(0, 40);
  }, [items, q]);

  const grouped = useMemo(() => {
    const g: Record<string, Item[]> = {};
    filtered.forEach((i) => { (g[i.category] ||= []).push(i); });
    return g;
  }, [filtered]);

  const flatOrder = useMemo(() => Object.values(grouped).flat(), [grouped]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, flatOrder.length - 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
      if (e.key === "Enter") {
        e.preventDefault();
        const item = flatOrder[active];
        if (item) { item.action(); onClose(); }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, active, flatOrder, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 grid place-items-start pt-[14vh] bg-background/60 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-[92vw] max-w-2xl rounded-2xl border border-primary/30 bg-card/90 backdrop-blur-2xl shadow-[0_0_60px_-12px_var(--primary)] overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Search className="h-4 w-4 text-primary" />
              <input
                autoFocus
                value={q}
                onChange={(e) => { setQ(e.target.value); setActive(0); }}
                placeholder="Cari task, project, employee, handbook, pengumuman… (Ctrl+K)"
                className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
              />
              <kbd className="text-[10px] px-1.5 py-0.5 rounded border border-border text-muted-foreground">ESC</kbd>
            </div>

            <div className="max-h-[55vh] overflow-y-auto py-2">
              {flatOrder.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-muted-foreground">No results</div>
              ) : (
                Object.entries(grouped).map(([cat, list]) => (
                  <div key={cat} className="px-2 mb-2">
                    <div className="px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{cat}</div>
                    {list.map((it) => {
                      const idx = flatOrder.indexOf(it);
                      const isActive = idx === active;
                      const Icon = it.icon;
                      return (
                        <button
                          key={it.id}
                          onMouseEnter={() => setActive(idx)}
                          onClick={() => { it.action(); onClose(); }}
                          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-all ${
                            isActive
                              ? "bg-primary/10 border border-primary/40 shadow-[0_0_18px_-8px_var(--primary)]"
                              : "border border-transparent hover:bg-accent"
                          }`}
                        >
                          <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm truncate">{it.label}</div>
                            {it.hint && <div className="text-[11px] text-muted-foreground truncate">{it.hint}</div>}
                          </div>
                          {isActive && <ArrowRight className="h-3.5 w-3.5 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between px-4 py-2 border-t border-border text-[11px] text-muted-foreground bg-secondary/40">
              <span className="inline-flex items-center gap-1.5"><Command className="h-3 w-3" /> Command Palette</span>
              <span>Ctrl+K buka/tutup · ↑↓ navigasi · ↵ pilih · Esc tutup</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
