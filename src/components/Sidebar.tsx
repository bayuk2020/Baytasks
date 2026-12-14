/* eslint-disable prettier/prettier */
import { Link, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  KanbanSquare,
  Calendar,
  BarChart3,
  Settings,
  BookOpen,
  Plus,
  Timer,
  NotebookPen,
  Library,
  Wallet,
  Flame,
  GripVertical,
  Camera,
  X,
  Network,
  Bot,
  Package,
  Home, CheckSquare, List, Target,
  Lightbulb,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "@/lib/store";
import { useState, useEffect } from "react";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/board", label: "Boards", icon: KanbanSquare },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/mindmap", label: "Mind Map", icon: Network },
  { to: "/habits", label: "Habits", icon: Flame },
  { to: "/journal", label: "Journal", icon: NotebookPen },
  { to: "/story", label: "Story", icon: Camera },
  { to: "/library", label: "Library", icon: Library },
  { to: "/calendar", label: "Calendar", icon: Calendar },
  { to: "/pomodoro", label: "Pomodoro", icon: Timer },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/docs", label: "Install & API", icon: BookOpen },
  { to: "/finance", label: "Finance Hub", icon: Wallet },
  { to: "/kantor-ai", label: "Kantor AI", icon: Bot },
  { to: "/katalog", label: "Katalog", icon: Package },
  { to: "/bank-ide", label: "Bank Ide", icon: Lightbulb }
];

export function Sidebar({ open = false, onClose }: { open?: boolean; onClose?: () => void }) {
  const loc = useLocation();

  const {
    boards,
    activeBoardId,
    setActiveBoard,
    addBoard,
    loadBoards,
    // KUNCI COOP: Nanti kita bikin fungsi ini di store.ts
    reorderBoards, 
  } = useStore() as any; // Pakai as any dulu sementara nunggu store.ts diupdate

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🚀");

  // STATE DRAG & DROP
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // =========================
  // LOAD BOARDS
  // =========================
  useEffect(() => {
    loadBoards();
  }, []);

  // =========================
  // DRAG & DROP HANDLERS
  // =========================
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = "move";
    // Biar tampilannya agak transparan pas ditarik
    setTimeout(() => {
      const el = document.getElementById(`board-${id}`);
      if (el) el.style.opacity = "0.4";
    }, 0);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // Wajib biar bisa di-drop
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (draggedId && draggedId !== targetId && reorderBoards) {
      // Panggil aksi tukar posisi ke store.ts
      reorderBoards(draggedId, targetId);
    }
  };

  const handleDragEnd = (id: string) => {
    setDraggedId(null);
    const el = document.getElementById(`board-${id}`);
    if (el) el.style.opacity = "1";
  };

  // Tutup drawer otomatis saat pindah halaman di mobile (UX standar drawer nav).
  const closeOnMobileNav = () => onClose?.();

  // ESC untuk menutup drawer di mobile.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  return (
    <>
      {/* BACKDROP -- hanya mobile, muncul saat drawer terbuka */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <aside
        className={`
          fixed md:static inset-y-0 left-0 z-50 md:z-auto
          w-64 shrink-0 flex flex-col border-r border-sidebar-border bg-sidebar/95 md:bg-sidebar/80 backdrop-blur-xl
          transition-transform duration-300 ease-out md:translate-x-0
          ${open ? "translate-x-0" : "-translate-x-full"}
        `}
      >
      {/* HEADER */}
      <div className="px-5 py-5 flex items-center gap-2">
        <div className="h-9 w-9 rounded-xl overflow-hidden neon-ring shrink-0">
          <img src="/kabyra-logo.jpeg" alt="BayTasks" className="h-full w-full object-cover" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-base font-semibold tracking-tight">BayTasks</div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Focus engine</div>
        </div>
        <button
          onClick={onClose}
          aria-label="Tutup menu"
          className="md:hidden h-8 w-8 grid place-items-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* NAVIGATION */}
      <nav className="px-3 py-2 flex flex-col gap-0.5">
        {navItems.map(({ to, label, icon: Icon }) => {
           const active = loc.pathname === to || (to === "/board" && loc.pathname.startsWith("/board")) || (to === "/library" && loc.pathname.startsWith("/book")) || (to === "/goals" && loc.pathname.startsWith("/goals"));
          return (
            <Link
              key={to}
              to={to}
              onClick={closeOnMobileNav}
              className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${active ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {active && (
                <motion.div
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-lg bg-accent border border-border"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              <Icon className="relative h-4 w-4" />
              <span className="relative">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* BOARDS HEADER */}
      <div className="px-5 mt-4 mb-2 flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Boards</span>
        <button
          onClick={() => setAdding((v) => !v)}
          className="h-6 w-6 grid place-items-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent"
          aria-label="Add board"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* ADD BOARD FORM */}
      {adding && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await addBoard(name.trim(), emoji);
            setName("");
            setEmoji("🚀");
            setAdding(false);
          }}
          className="px-3 mb-2"
        >
          <div className="flex gap-2 items-center">
            <input value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="🚀" className="w-14 rounded-md bg-secondary px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring" />
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="New board name" className="flex-1 rounded-md bg-secondary px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring" />
          </div>
          <button type="submit" className="mt-2 w-full rounded-md bg-cyan-500/20 border border-cyan-400/20 px-3 py-1.5 text-sm text-cyan-200 light:text-cyan-800 hover:bg-cyan-500/30 transition">
            Create Board
          </button>
        </form>
      )}

      {/* BOARDS LIST (DRAGGABLE) */}
      <div className="px-2 flex flex-col gap-0.5 overflow-y-auto">
        {/* Pastikan boards sudah di-sort berdasarkan posisi dari backend */}
        {[...boards].sort((a, b) => (a.position || 0) - (b.position || 0)).map((b) => (
          <div
            key={b.id}
            id={`board-${b.id}`}
            draggable
            onDragStart={(e) => handleDragStart(e, b.id)}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, b.id)}
            onDragEnd={() => handleDragEnd(b.id)}
            className="relative flex items-center group cursor-grab active:cursor-grabbing"
          >
            <Link
              to="/board"
              onClick={() => {
                setActiveBoard(b.id);
                closeOnMobileNav();
              }}
              className={`
                flex-1 flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm transition-colors
                ${activeBoardId === b.id ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-accent/60"}
              `}
            >
              <GripVertical className="h-3 w-3 opacity-0 group-hover:opacity-50 transition-opacity -ml-1 cursor-grab" />
              <span className="text-base leading-none -ml-1">{b.emoji}</span>
              <span className="truncate">{b.name}</span>
            </Link>
            
            {/* Indikator visual saat di-drag over */}
            {draggedId === b.id && <div className="absolute inset-0 border-2 border-dashed border-primary/50 rounded-lg pointer-events-none" />}
          </div>
        ))}
      </div>
      </aside>
    </>
  );
}