import { Suspense, useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowLeftRight, ChartNoAxesColumnIncreasing, LayoutGrid, Sparkles } from "lucide-react";
import { OfflineNotice } from "@/components/feedback/status";
import { Skeleton } from "@/components/ui/primitives/skeleton";

const links = [
  { path: "/", label: "Dashboard", Icon: LayoutGrid },
  { path: "/transactions", label: "Transactions", Icon: ArrowLeftRight },
  { path: "/assistant", label: "Assistant", Icon: Sparkles },
];
export function AppLayout() {
  const location = useLocation();
  const previous = useRef(location);
  const searches = useRef<Record<string, string>>({});
  if (previous.current.pathname !== location.pathname) {
    searches.current[previous.current.pathname.toLowerCase()] = previous.current.search;
    previous.current = location;
  } else previous.current = location;
  useEffect(() => {
    document.title = `FinTrack — ${links.find((item) => item.path === location.pathname.toLowerCase())?.label || "AI Finance Tracker"}`;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      document.documentElement.style.setProperty("--viewport-height", `${viewport.height}px`);
      document.documentElement.toggleAttribute(
        "data-keyboard-open",
        window.innerHeight - viewport.height > 120,
      );
    };
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, [location.pathname]);
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/" aria-label="FinTrack home">
            <span>
              <ChartNoAxesColumnIncreasing />
            </span>
            FinTrack
          </Link>
          <nav className="main-nav" aria-label="Main navigation">
            {links.map(({ path, label, Icon }) => (
              <NavLink key={path} to={`${path}${searches.current[path] || ""}`} end={path === "/"}>
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <OfflineNotice />
      <main id="main" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="page space-y-4" aria-busy="true">
              <p role="status">Loading page…</p>
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-80 w-full" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
