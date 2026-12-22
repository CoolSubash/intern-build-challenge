import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Route, Routes } from "react-router-dom";
import { api } from "./api/client";
import { Container } from "./components/ui";
import { AssumptionsPage } from "./pages/AssumptionsPage";
import { DealDetailPage } from "./pages/DealDetailPage";
import { DealsPage } from "./pages/DealsPage";
import { ShortlistPage } from "./pages/ShortlistPage";

function Nav() {
  const shortlist = useQuery({ queryKey: ["shortlist", "all"], queryFn: () => api.listShortlist() });
  const count = shortlist.data?.length ?? 0;
  const link = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center whitespace-nowrap rounded-lg px-2.5 py-2 text-sm sm:px-3 font-semibold transition ${
      isActive ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-2">
        <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="DealDesk home">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <span aria-hidden className="text-lg font-extrabold tracking-tight text-blue-950 max-[400px]:hidden">
            Deal<span className="text-blue-600">Desk</span>
          </span>
        </Link>
        <nav className="flex items-center gap-1">
          <NavLink to="/" end className={link}>
            Deals
          </NavLink>
          <NavLink to="/shortlist" className={link}>
            <span aria-hidden className="mr-1 text-amber-500">
              ★
            </span>
            Shortlist
            {count > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs font-bold text-slate-900">{count}</span>}
          </NavLink>
          <NavLink to="/assumptions" className={link}>
            <span className="hidden sm:inline">Assumptions</span>
            <span className="sm:hidden">Settings</span>
          </NavLink>
        </nav>
      </Container>
    </header>
  );
}

function NotFound() {
  return (
    <Container className="py-20 text-center">
      <p className="text-slate-700">That page doesn't exist.</p>
      <Link to="/" className="mt-2 inline-block font-semibold text-blue-700 hover:underline">
        Back to listings
      </Link>
    </Container>
  );
}

export function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Nav />
      <main className="flex-1 pb-16">
        <Routes>
          <Route path="/" element={<DealsPage />} />
          <Route path="/deals/:id" element={<DealDetailPage />} />
          <Route path="/shortlist" element={<ShortlistPage />} />
          <Route path="/assumptions" element={<AssumptionsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        Synthetic data for a build challenge. Estimates are not advice; verify before you offer.
      </footer>
    </div>
  );
}
