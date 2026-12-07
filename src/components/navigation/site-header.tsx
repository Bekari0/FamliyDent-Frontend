import { Button, Container, IconButton } from "@/ui-kit";
import { Calendar, Menu, Phone, X } from "lucide-react";
import { AnimatePresence, m as motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { MobileNavGroup } from "./mobile-nav-group";
import { SiteWordmark } from "./site-wordmark";
import { NavDropdown, type NavDropdownItem } from "./nav-dropdown";

interface SiteHeaderProps {
  onOpenBooking: () => void;
}

const MORE_ITEMS: NavDropdownItem[] = [
  { label: "Отзывы", href: "/reviews" },
  { label: "Блог", href: "/blog" },
  { label: "Стоматологический туризм", href: "/tourism" },
  { label: "FAQ", href: "/#faq" },
];

const bookingButton = "shrink-0 border-paper bg-paper text-ink shadow-md hover:border-accent hover:bg-accent";

export function SiteHeader({ onOpenBooking }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [visibility, setVisibility] = useState<"top" | "visible" | "hidden">("top");
  const location = useLocation();
  const currentPath = location.pathname;
  const lastScrollY = useRef(0);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const headerHeight = headerRef.current?.offsetHeight ?? 0;

      // The fixed header still covers the page's reserved top space here.
      if (currentScrollY <= headerHeight) {
        setVisibility("top");
      } else if (
        menuOpen ||
        headerRef.current?.contains(document.activeElement)
      ) {
        setVisibility("visible");
      } else {
        setVisibility(currentScrollY > lastScrollY.current ? "hidden" : "visible");
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [menuOpen]);

  const isPeopleActive = currentPath === "/doctors";
  const isAboutActive = currentPath.startsWith("/about");
  const isMoreActive = ["/reviews", "/blog", "/tourism"].includes(currentPath);
  const isHidden = visibility === "hidden" && !menuOpen;

  return (
    <header
      ref={headerRef}
      onFocusCapture={() => setVisibility((current) => current === "hidden" ? "visible" : current)}
      className={`fixed inset-x-0 top-0 z-[60] w-full border-b border-rule/20 bg-ink/95 text-paper shadow-header backdrop-blur-xl ${visibility === "top" ? "" : "motion-safe:transition-transform motion-safe:duration-(--dur-short) motion-safe:ease-in-out"} ${isHidden ? "-translate-y-full" : ""}`}
      data-ui-scheme="inverse"
    >
      <Container className="flex h-(--header-height) items-center justify-between gap-4">
        {/* Logo */}
        <Link
          to="/"
          onClick={() => {
            window.scrollTo({ top: 0, left: 0, behavior: "auto" });
            setMenuOpen(false);
          }}
          className="group flex min-w-0 items-center rounded-lg p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus xl:shrink-0"
          aria-label="Family Dent Главная"
        >
          <SiteWordmark />
        </Link>

        {/* Desktop Nav Links */}
        <nav aria-label="Основная навигация" className="hidden xl:flex items-center gap-2 bg-surface/[0.04] border border-on-dark/10 rounded-full px-3.5 py-1 shadow-lg shrink-0 whitespace-nowrap">
          <Link
            to="/services"
            aria-current={currentPath === "/services" ? "page" : undefined}
            className={`type-caption px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
              currentPath === "/services"
                ? "text-on-dark "
                : "text-on-dark/70 hover:text-on-dark"
            }`}
          >
            Услуги
          </Link>

          <Link
            to="/results"
            aria-current={currentPath === "/results" ? "page" : undefined}
            className={`type-caption px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
              currentPath === "/results"
                ? "text-on-dark "
                : "text-on-dark/70 hover:text-on-dark"
            }`}
          >
            Результаты лечения
          </Link>

          <Link
            to="/doctors"
            aria-current={isPeopleActive ? "page" : undefined}
            className={`type-caption px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
              isPeopleActive
                ? "text-on-dark "
                : "text-on-dark/70 hover:text-on-dark"
            }`}
          >
            Люди Family Dent
          </Link>

          <Link
            to="/about"
            aria-current={isAboutActive ? "page" : undefined}
            className={`type-caption px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
              isAboutActive
                ? "text-on-dark "
                : "text-on-dark/70 hover:text-on-dark"
            }`}
          >
            О клинике
          </Link>

          <Link
            to="/contacts"
            aria-current={currentPath === "/contacts" ? "page" : undefined}
            className={`type-caption px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
              currentPath === "/contacts"
                ? "text-on-dark "
                : "text-on-dark/70 hover:text-on-dark"
            }`}
          >
            Контакты
          </Link>

          <NavDropdown label="Ещё" items={MORE_ITEMS} isActive={isMoreActive} />
        </nav>

        {/* Desktop Right Actions */}
        <div className="hidden xl:flex items-center gap-3 shrink-0 whitespace-nowrap">
          <a
            href="tel:+992446606600"
            className="type-caption flex items-center gap-2 text-paper/85 hover:text-accent-2 transition-colors whitespace-nowrap shrink-0"
          >
            <div className="w-7 h-7 rounded-full bg-accent/20 flex items-center justify-center text-brand-text shrink-0">
              <Phone className="size-3.5" aria-hidden="true" />
            </div>
            <span className="whitespace-nowrap">+992 446 60 66 00</span>
          </a>

          <Button
            size="sm"
            onClick={onOpenBooking}
            className={bookingButton}
            data-ui-scheme="default"
          >
            <Calendar className="size-3.5 shrink-0 text-ink" aria-hidden="true" />
            <span>Записаться</span>
          </Button>
        </div>

        {/* Mobile Hamburger Toggle */}
        <IconButton
          size="sm"
          onClick={() => setMenuOpen(!menuOpen)}
          className="size-11 rounded-xl border-on-dark/10 bg-surface/5 text-on-dark xl:hidden"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? "mobile-navigation" : undefined}
          aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
        >
          {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </IconButton>
      </Container>

      {/* Mobile Drawer Menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            id="mobile-navigation"
            aria-label="Основная навигация"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="xl:hidden bg-ink border-b border-rule/20 px-6 py-6 flex flex-col items-center gap-4 text-center overflow-y-auto max-h-[calc(100dvh-var(--header-height))]"
            data-ui-scheme="inverse"
          >
            <Link
              to="/services"
              onClick={() => setMenuOpen(false)}
              className="type-heading-5 text-paper hover:text-brand-text py-1"
            >
              Услуги
            </Link>

            <Link
              to="/results"
              onClick={() => setMenuOpen(false)}
              className="type-heading-5 text-paper hover:text-brand-text py-1"
            >
              Результаты лечения
            </Link>

            <Link
              to="/doctors"
              onClick={() => setMenuOpen(false)}
              className="type-heading-5 text-paper hover:text-brand-text py-1"
            >
              Люди Family Dent
            </Link>

            <Link
              to="/about"
              onClick={() => setMenuOpen(false)}
              className="type-heading-5 text-paper hover:text-brand-text py-1"
            >
              О клинике
            </Link>

            <Link
              to="/contacts"
              onClick={() => setMenuOpen(false)}
              className="type-heading-5 text-paper hover:text-brand-text py-1"
            >
              Контакты
            </Link>

            <MobileNavGroup
              label="Ещё"
              items={MORE_ITEMS}
              onItemClick={() => setMenuOpen(false)}
            />

            <div className="w-full h-[1px] bg-rule/20 my-2" />

            <Button
              size="sm"
              onClick={() => {
                setMenuOpen(false);
                onOpenBooking();
              }}
              className={`w-full ${bookingButton}`}
              data-ui-scheme="default"
            >
              <Calendar className="size-4" aria-hidden="true" />
              <span>Записаться на приём</span>
            </Button>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
