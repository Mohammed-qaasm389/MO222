import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { ToastContainer, Slide } from "react-toastify";
import {
  Menu,
  X,
  FileText,
  PlusCircle,
  Receipt,
  BarChart3,
  Settings as SettingsIcon,
  LogOut,
} from "lucide-react";

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

import { supabase, supabaseConfigError } from "./lib/supabase";
import { queryClient } from "./lib/queryClient";
import { queryKeys } from "./lib/queryKeys";
import { getSession, signOut } from "./services/authService";

import { ErrorBox, Loading } from "./ui";
import Login from "./pages/Login";
import Invoices from "./pages/Invoices";
import InvoiceForm from "./pages/InvoiceForm";
import InvoiceView from "./pages/InvoiceView";
import Expenses from "./pages/Expenses";
import ExpenseForm from "./pages/ExpenseForm";
import ExpensePrint from "./pages/ExpensePrint";
import ProfitReport from "./pages/ProfitReport";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <>
      <Content />

      <ToastContainer
        position="top-center"
        autoClose={3000}
        rtl
        transition={Slide}
        className="toast-lux"
      />
    </>
  );
}

function Content() {
  const [menuOpen, setMenuOpen] = useState(false);

  const location = useLocation();
  const reduceMotion = useReducedMotion();

  const session = useQuery({
    queryKey: queryKeys.session,
    queryFn: getSession,
    enabled: !!supabase,
    staleTime: Infinity,
  });

  const logout = useMutation({ mutationFn: signOut });

  useEffect(() => {
    if (!supabase) return;

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const old = queryClient.getQueryData(queryKeys.session);

      if (old?.user.id !== next?.user.id) {
        queryClient.removeQueries({
          predicate: (q) => q.queryKey[0] !== "session",
        });
      }

      queryClient.setQueryData(queryKeys.session, next);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  if (supabaseConfigError) {
    return <ErrorBox error={supabaseConfigError} />;
  }

  if (session.isPending) return <Loading />;

  if (session.error) {
    return <ErrorBox error={session.error} retry={session.refetch} />;
  }

  if (!session.data) return <Login />;

  const userId = session.data.user.id;

  const links = [
    {
      to: "/",
      label: "الفواتير",
      icon: FileText,
      end: true,
    },
    {
      to: "/new",
      label: "فاتورة جديدة",
      icon: PlusCircle,
    },
    {
      to: "/expenses",
      label: "المصروفات",
      icon: Receipt,
    },
    {
      to: "/report",
      label: "تقرير الأرباح",
      icon: BarChart3,
    },
    {
      to: "/settings",
      label: "إعدادات المحل",
      icon: SettingsIcon,
    },
  ];

  // نفس ألوان وروح التصميم الأصلي
  const link = `
  btn-2
  flex items-center justify-center gap-2
  rounded-md px-4 py-3
  hover:-translate-y-0.5
`;

  const menuVariants = {
    hidden: {
      opacity: 0,
      y: reduceMotion ? 0 : -15,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduceMotion ? 0 : 0.4,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: reduceMotion ? 0 : 0.08,
        delayChildren: reduceMotion ? 0 : 0.1,
      },
    },
    exit: {
      opacity: 0,
      y: reduceMotion ? 0 : -12,
      transition: {
        duration: reduceMotion ? 0 : 0.2,
      },
    },
  };

  const itemVariants = {
    hidden: {
      opacity: 0,
      y: reduceMotion ? 0 : 16,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduceMotion ? 0 : 0.4,
      },
    },
  };

  const handleLogout = () => {
    setMenuOpen(false);
    logout.mutate();
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
      {/* HEADER */}

      <header
        className={`
          no-print relative mb-7 rounded-2xl
          border border-[#c9d8f5] bg-white
          p-3 shadow-sm
          ${menuOpen ? "z-[120]" : "z-40"}
        `}>
        <div className="flex min-h-[76px] items-center justify-between gap-4">
          {/* LOGO */}

          <NavLink
            to="/"
            onClick={() => setMenuOpen(false)}
            className="flex shrink-0 items-center">
            <img
              src="/mmmm.png"
              alt="شركة الجميل"
              className="
                h-16 w-auto max-w-[240px]
                object-contain
                transition-transform duration-300
                hover:scale-105
              "
            />
          </NavLink>

          {/* MOBILE MENU BUTTON */}

          <motion.button
            type="button"
            whileTap={reduceMotion ? {} : { scale: 0.9 }}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            className="
  btn-2
  flex h-12 w-12 shrink-0
  items-center justify-center
  p-0
  sm:hidden
">
            <AnimatePresence mode="wait" initial={false}>
              {menuOpen ? (
                <motion.span
                  key="x"
                  initial={{ opacity: 0, rotate: -90, scale: 0.6 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 90, scale: 0.6 }}
                  transition={{ duration: 0.2 }}>
                  <X size={26} strokeWidth={2.5} />
                </motion.span>
              ) : (
                <motion.span
                  key="menu"
                  initial={{ opacity: 0, rotate: 90, scale: 0.6 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: -90, scale: 0.6 }}
                  transition={{ duration: 0.2 }}>
                  <Menu size={26} strokeWidth={2.5} />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>

          {/* DESKTOP LINKS */}

          <div className="hidden items-center gap-2 lg:flex">
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={link}>
                <Icon size={19} />
                {label}
              </NavLink>
            ))}

            <button
              className="
                btn-2 ms-2 flex items-center gap-2
                hover:-translate-y-0.5
              "
              disabled={logout.isPending}
              onClick={handleLogout}>
              <LogOut size={19} />
              تسجيل الخروج
            </button>
          </div>
        </div>

        {/* TABLET LINKS */}

        <div className="mt-3 hidden flex-wrap items-center gap-2 border-t border-[#e3e9f7] pt-3 sm:flex lg:hidden">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={link}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}

          <button
            className="btn-2 ms-auto flex items-center gap-2"
            disabled={logout.isPending}
            onClick={handleLogout}>
            <LogOut size={18} />
            تسجيل الخروج
          </button>
        </div>
      </header>

      {/* MOBILE FULLSCREEN MENU */}

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="mobile-menu"
            key="mobile-menu"
            variants={menuVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="
              no-print fixed inset-0 z-[100]
              flex flex-col overflow-y-auto
              bg-[#f0f1f6]
              sm:hidden
            ">
            {/* MENU TOP */}

            <div
              className="
              flex min-h-[85px] items-center
              justify-between border-b border-[#c9d8f5]
              bg-white px-6
            ">
              <img
                src="/mmmm.png"
                alt="شركة الجميل"
                className="h-16 w-auto max-w-[220px] object-contain"
              />

              <Link to="/" className="text-sm font-bold text-[#466bb0]">
                القائمة الرئيسية
              </Link>
            </div>

            {/* MENU ITEMS */}

            <div className="flex flex-1 flex-col justify-center px-5 py-8">
              <motion.p
                variants={itemVariants}
                className="mb-5 text-sm font-bold text-[#7b8290]">
                تصفح الأقسام
              </motion.p>

              <div className="flex flex-col gap-3">
                {links.map(({ to, label, icon: Icon, end }) => (
                  <motion.div key={to} variants={itemVariants}>
                    <NavLink
                      to={to}
                      end={end}
                      onClick={() => setMenuOpen(false)}
                      className={`
                        flex min-h-[64px] items-center
                        justify-between rounded-xl
                        border px-5 py-4
                        font-bold transition-all duration-300
                        active:scale-[0.98]
                        ${
                          location.pathname === to ||
                          (to === "/" && location.pathname === "/")
                            ? "border-[#466bb0] bg-[#466bb0] text-white shadow-md"
                            : "border-[#d5dae2] bg-white text-[#466bb0] hover:border-[#466bb0] hover:bg-[#e3eafa]"
                        }
                      `}>
                      <span className="flex items-center gap-4">
                        <Icon size={23} />
                        <span className="text-lg">{label}</span>
                      </span>

                      <span className="text-xl opacity-60">←</span>
                    </NavLink>
                  </motion.div>
                ))}
              </div>

              {/* LOGOUT */}

              <motion.div variants={itemVariants} className="mt-6">
                <button
                  onClick={handleLogout}
                  disabled={logout.isPending}
                  className="
                    flex min-h-[58px] w-full
                    items-center justify-center gap-3
                    rounded-xl border border-red-200
                    bg-white px-5 py-4
                    font-bold text-red-600
                    transition-all duration-300
                    hover:bg-red-50 active:scale-[0.98]
                    disabled:opacity-50
                  ">
                  <LogOut size={21} />

                  {logout.isPending ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}
                </button>
              </motion.div>

              <motion.p
                variants={itemVariants}
                className="mt-10 text-center text-xs text-[#7b8290]">
                شركة الجميل © {new Date().getFullYear()}
              </motion.p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ErrorBox error={logout.error} />

      {/* ROUTES */}

      <Routes>
        <Route path="/" element={<Invoices userId={userId} />} />

        <Route
          path="/new"
          element={<InvoiceForm key="new" userId={userId} />}
        />

        <Route
          path="/edit/:id"
          element={<InvoiceForm key="edit" userId={userId} />}
        />

        <Route path="/invoice/:id" element={<InvoiceView userId={userId} />} />

        <Route path="/expenses" element={<Expenses userId={userId} />} />

        <Route
          path="/expenses/new"
          element={<ExpenseForm key="new" userId={userId} />}
        />

        <Route
          path="/expenses/edit/:id"
          element={<ExpenseForm key="edit" userId={userId} />}
        />

        <Route
          path="/expenses/print/:id"
          element={<ExpensePrint userId={userId} />}
        />

        <Route path="/report" element={<ProfitReport userId={userId} />} />

        <Route path="/settings" element={<Settings userId={userId} />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
