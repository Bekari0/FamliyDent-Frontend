import { ChevronDown } from "lucide-react";
import { AnimatePresence, m as motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

export interface NavDropdownItem {
  label: string;
  href: string;
}

interface NavDropdownProps {
  label: string;
  items: NavDropdownItem[];
  isActive?: boolean;
}

export function NavDropdown({ label, items, isActive }: NavDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const location = useLocation();

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 150);
  };

  const toggleClick = () => {
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (containerRef.current?.contains(document.activeElement))
          triggerRef.current?.focus();
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  // Close when route location changes
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname, location.hash]);

  return (
    <div
      ref={containerRef}
      className="relative inline-block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        ref={triggerRef}
        onClick={toggleClick}
        aria-expanded={isOpen}
        aria-haspopup="true"
        className={`type-button relative transition-colors duration-200 cursor-pointer rounded px-1.5 py-1 flex items-center gap-1 focus:outline-none focus:ring-1 focus:ring-accent/50 ${
          isActive || isOpen
            ? "text-on-dark"
            : "text-on-dark/70 hover:text-on-dark"
        }`}
      >
        <span>{label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? "rotate-180 text-brand-text" : "text-on-dark/60"}`}
        />

        {(isActive || isOpen) && (
          <motion.span
            layoutId="activeNavIndicator"
            className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-[2px] bg-accent rounded-full"
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          />
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="absolute left-0 top-full mt-2 min-w-[280px] w-max max-w-[340px] sm:max-w-[380px] rounded-2xl bg-ink/95 border border-rule/20 p-2 shadow-2xl backdrop-blur-xl z-50"
            data-ui-scheme="inverse"
          >
            <div className="flex flex-col gap-0.5">
              {items.map((item) => {
                const isItemActive =
                  location.pathname + location.hash === item.href;
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setIsOpen(false)}
                    aria-current={isItemActive ? "page" : undefined}
                    className={`type-caption px-3.5 py-2.5 rounded-xl transition-all flex items-center justify-between gap-3 whitespace-normal break-words ${
                      isItemActive
                        ? "bg-accent/20 text-brand-text "
                        : "text-on-dark/80 hover:text-on-dark hover:bg-surface/10"
                    }`}
                  >
                    <span className="flex-1 break-words">{item.label}</span>
                    {isItemActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                    )}
                  </Link>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
