"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { motion } from "motion/react";
import { AppleLogo } from "./startup-screen";
import WordClock from "./word-clock";
import "./desktop-menu.css";

export const useMenuBarPanel = (isOpen: boolean, onClose: () => void) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }
    const panel = panelRef.current;
    const trigger = document.querySelector<HTMLButtonElement>(".menu-bar .active");
    if (panel?.classList.contains("desktop-commands") && trigger) {
      panel.style.left = `${trigger.offsetLeft}px`;
    }
    (panel?.querySelector<HTMLElement>("input[type=search]") ?? panel)?.focus();
    const dismissOutside = (event: PointerEvent | FocusEvent) => {
      const target = event.target as Element;
      if (panelRef.current?.contains(target)) {
        return;
      }
      if (target.closest(".cc-menu-button")) {
        return;
      }
      onClose();
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, [isOpen, onClose]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") {
      return;
    }
    document.querySelector<HTMLButtonElement>(".menu-bar .active")?.focus();
    onClose();
  };

  return { panelRef, handleKeyDown };
};

export const menuBarPanelMotion = {
  initial: { opacity: 0, y: -6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.97 },
  transition: { duration: 0.16, ease: "easeOut" },
} as const;

type Command = {
  label: string;
  run: () => void;
  icon?: string;
  iconPlate?: number;
  divider?: boolean;
  disabled?: boolean;
  checked?: boolean;
  minimized?: boolean;
};

type StatusItem = {
  id: "wifi" | "battery" | "controlCenter";
  label: string;
  icon: ReactNode;
  panel: (isOpen: boolean, onClose: () => void) => ReactNode;
};

const menuNames = ["Apple", "Asier", "File", "Edit", "View", "Window", "Help"] as const;
type MenuName = (typeof menuNames)[number];
type Panel = MenuName | StatusItem["id"] | "Calendar";

const wallpapers = [
  { name: "Original", url: "/asier/wallpaper.jpg" },
  { name: "Alpenglow", url: "/asier/instagram/alpenglow.webp" },
  { name: "Glacier lake", url: "/asier/instagram/glacier-lake.webp" },
  { name: "Milky Way", url: "/asier/instagram/milky-way.webp" },
];

function Calendar({ onClose }: { onClose: () => void }) {
  const { panelRef, handleKeyDown } = useMenuBarPanel(true, onClose);
  const [now, setNow] = useState(() => new Date());
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const zurich = now.toLocaleTimeString("en-GB", { timeZone: "Europe/Zurich" });

  return (
    <motion.div
      ref={panelRef}
      {...menuBarPanelMotion}
      tabIndex={-1}
      className="wifi-menu desktop-calendar desktop-only"
      role="dialog"
      aria-label="Calendar"
      onKeyDown={handleKeyDown}
    >
      <div className="calendar-header">
        <b aria-live="polite">
          {month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        </b>
        <button aria-label="Previous month" onClick={() => setOffset(offset - 1)}>
          ‹
        </button>
        <button onClick={() => setOffset(0)}>Today</button>
        <button aria-label="Next month" onClick={() => setOffset(offset + 1)}>
          ›
        </button>
      </div>
      <div className="calendar-days">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((name) => (
          <small key={name}>{name}</small>
        ))}
        {Array.from({ length: days }, (_, index) => (
          <span
            key={index}
            style={index === 0 ? { gridColumnStart: ((month.getDay() + 6) % 7) + 1 } : undefined}
            aria-current={!offset && index + 1 === now.getDate() ? "date" : undefined}
          >
            {index + 1}
          </span>
        ))}
      </div>
      <div className="calendar-zurich">
        <div>
          <b>Zürich</b>
          <small>Asier’s local time</small>
        </div>
        <time>{zurich}</time>
      </div>
    </motion.div>
  );
}

function CommandPanel({
  name,
  items,
  search,
  onClose,
  onSwitch,
  children,
}: {
  name: MenuName;
  items: Command[];
  search: Command[];
  onClose: () => void;
  onSwitch: (name: MenuName) => void;
  children?: ReactNode;
}) {
  const { panelRef, handleKeyDown } = useMenuBarPanel(true, onClose);
  const [query, setQuery] = useState("");
  const filter = query.trim().toLowerCase();
  const results = filter
    ? search.filter((item) => item.label.toLowerCase().includes(filter))
    : items;

  const navigate = (event: React.KeyboardEvent<HTMLDivElement>) => {
    handleKeyDown(event);
    const input = event.target instanceof HTMLInputElement;
    if (!input && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      const step = event.key === "ArrowLeft" ? -1 : 1;
      onSwitch(menuNames[(menuNames.indexOf(name) + step + menuNames.length) % menuNames.length]);
      return;
    }
    if (input && event.key === "Enter") {
      event.currentTarget.querySelector<HTMLButtonElement>("button:enabled")?.click();
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("button:enabled, input"),
    );
    const index = controls.indexOf(event.target as HTMLElement);
    const next = event.key === "ArrowDown" ? index + 1 : (index < 0 ? controls.length : index) - 1;
    controls[(next + controls.length) % controls.length]?.focus();
  };

  return (
    <motion.div
      ref={panelRef}
      {...menuBarPanelMotion}
      tabIndex={-1}
      className="wifi-menu desktop-commands desktop-only"
      role="dialog"
      aria-label={name}
      onKeyDown={navigate}
    >
      {name === "Help" && (
        <label className="menu-search">
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          >
            <circle cx="6.5" cy="6.5" r="5" />
            <path d="m10.5 10.5 4 4" />
          </svg>
          <input
            type="search"
            aria-label="Search apps and projects"
            placeholder="Search apps and projects"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      {children}
      {results.map((item, index) => (
        <Fragment key={index}>
          {item.divider && !filter && <hr />}
          <button
            type="button"
            className="desktop-command"
            disabled={item.disabled}
            aria-pressed={item.checked}
            title={item.minimized ? "Minimized" : undefined}
            onClick={() => {
              onClose();
              item.run();
            }}
          >
            <span aria-hidden="true">{name !== "Window" && item.checked && "✓"}</span>
            {item.icon && (
              <i
                className={name === "Window" ? "window-menu-icon" : undefined}
                style={{
                  backgroundImage: `url("${item.icon}")`,
                  backgroundSize: item.iconPlate ? `${100 / item.iconPlate}%` : undefined,
                }}
              />
            )}
            {item.label}
            {name === "Window" && (item.checked || item.minimized) && (
              <svg
                className="window-menu-state"
                width="14"
                height="14"
                viewBox="0 0 14 14"
                aria-hidden="true"
              >
                <circle cx="7" cy="7" r="7" fill={item.minimized ? "#ffbd2e" : "#0a84ff"} />
                <path
                  d={item.minimized ? "M4 7h6" : "M3.7 7.2 6 9.5 10.4 4.7"}
                  fill="none"
                  stroke={item.minimized ? "#704100" : "white"}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </Fragment>
      ))}
      {!results.length && <p role="status">No matches. Try “ski”.</p>}
    </motion.div>
  );
}

function SystemDialog({
  saver,
  wallpaper,
  onClose,
}: {
  saver: boolean;
  wallpaper: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={saver ? "Screen saver" : "About This Mac"}
      className={saver ? "desktop-saver" : "desktop-about"}
      onCancel={onClose}
      onKeyDown={saver ? (event) => {
        event.preventDefault();
        onClose();
      } : undefined}
      onClick={(event) => {
        if (saver || event.target === event.currentTarget) onClose();
      }}
    >
      {saver ? (
        <WordClock />
      ) : (
        <div>
          <button aria-label="Close" onClick={onClose}>
            ×
          </button>
          <div className="about-display" style={{ backgroundImage: `url("${wallpaper}")` }} />
          <h2>AsierOS</h2>
          <p>Alpine Edition</p>
          <dl>
            <dt>Processor</dt>
            <dd>1 overclocked brain cell</dd>
            <dt>Memory</dt>
            <dd>Powder days only</dd>
            <dt>Storage</dt>
            <dd>2 TB of the same mountain</dd>
          </dl>
        </div>
      )}
    </dialog>
  );
}

export default function DesktopMenuBar({
  clock,
  email,
  profile,
  files,
  layout,
  windows,
  help,
  search,
  status,
  iconsHidden,
  onToggleIcons,
}: {
  clock: ReactNode;
  email: string;
  profile: Command[];
  files: Command[];
  layout: Command[];
  windows: Command[];
  help: Command[];
  search: Command[];
  status: StatusItem[];
  iconsHidden: boolean;
  onToggleIcons: () => void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [dialog, setDialog] = useState<"about" | "saver" | null>(null);
  const [wallpaper, setWallpaper] = useState(wallpapers[0]);
  const [snow, setSnow] = useState(false);
  const [notice, setNotice] = useState("");
  const close = useCallback(() => setPanel(null), []);
  // A click that follows a hover switch should leave the new menu open.
  const openedByHover = useRef<Panel | null>(null);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 700px)");
    const dismiss = () => {
      setPanel(null);
      setDialog(null);
    };
    mobile.addEventListener("change", dismiss);
    return () => mobile.removeEventListener("change", dismiss);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const copy = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(message);
    } catch {
      window.prompt("Copy this text", value);
    }
  };

  const commands: Record<MenuName, Command[]> = {
    Apple: [
      { label: "About This Mac", run: () => setDialog("about") },
      { label: "Control Center…", run: () => setPanel("controlCenter"), divider: true },
      { label: "Start Screen Saver", run: () => setDialog("saver"), divider: true },
    ],
    Asier: profile,
    File: files,
    Edit: [
      ...layout,
      {
        label: "Copy Asier’s Email",
        run: () => copy(email, "Email address copied"),
        divider: true,
      },
      {
        label: "Copy Portfolio Link",
        run: () => copy("https://www.asierbayon.com/", "Portfolio link copied"),
      },
    ],
    View: [
      { label: "Let It Snow", checked: snow, run: () => setSnow(!snow) },
      { label: iconsHidden ? "Show Desktop Icons" : "Hide Desktop Icons", run: onToggleIcons },
    ],
    Window: windows,
    Help: help,
  };
  const activeMenu = menuNames.find((name) => name === panel);
  const trigger = (id: Panel, label: string, content: ReactNode) => (
    <button
      key={id}
      type="button"
      aria-label={label}
      aria-expanded={panel === id}
      aria-haspopup="dialog"
      className={`cc-menu-button menu-${id} ${panel === id ? "active" : ""}`}
      onPointerDown={(event) => {
        if (panel === id) event.preventDefault();
      }}
      onClick={() => {
        const keepOpen = openedByHover.current === id;
        openedByHover.current = null;
        setPanel(panel === id && !keepOpen ? null : id);
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && activeMenu && activeMenu !== id && id in commands) {
          openedByHover.current = id;
          setPanel(id);
        }
      }}
      onPointerLeave={() => {
        openedByHover.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setPanel(id);
        }
      }}
    >
      {content}
    </button>
  );

  return (
    <>
      {wallpaper !== wallpapers[0] && (
        <div
          className="desktop-only desktop-wallpaper"
          style={{ backgroundImage: `url("${wallpaper.url}")` }}
        />
      )}
      {snow && (
        <div className="desktop-only desktop-snow" aria-hidden="true">
          {Array.from({ length: 90 }, (_, i) => (
            <i
              key={i}
              style={{
                left: `${(i * 47.3) % 100}%`,
                top: `${(i * 61.8) % 100}%`,
                width: 2 + (i % 4),
                opacity: 0.4 + (i % 7) / 12,
                animationDuration: `${7 + ((i * 13) % 11)}s`,
                animationDelay: `-${(i * 3.7) % 17}s`,
              }}
            />
          ))}
        </div>
      )}
      <div className="menu-bar desktop-only" role="group" aria-label="Desktop menu bar">
        <div>
          {menuNames.map((name) =>
            trigger(
              name,
              name,
              name === "Apple" ? (
                <AppleLogo className="menu-mark" />
              ) : name === "Asier" ? (
                <b>Asier</b>
              ) : (
                name
              ),
            ),
          )}
        </div>
        <div>
          {status.map(({ id, label, icon }) => trigger(id, label, icon))}
          {trigger("Calendar", "Calendar", clock)}
        </div>
      </div>
      {activeMenu && (
        <CommandPanel
          key={activeMenu}
          name={activeMenu}
          items={commands[activeMenu]}
          search={[...profile, ...files, ...search]}
          onSwitch={setPanel}
          onClose={close}
        >
          {activeMenu === "View" && (
            <div className="wallpaper-picker">
              <small>Wallpaper</small>
              {wallpapers.map((photo) => (
                <button
                  key={photo.name}
                  aria-label={photo.name}
                  title={photo.name}
                  aria-pressed={photo === wallpaper}
                  style={{ backgroundImage: `url("${photo.url}")` }}
                  onClick={() => setWallpaper(photo)}
                />
              ))}
            </div>
          )}
        </CommandPanel>
      )}
      {status.map((item) => (
        <Fragment key={item.id}>{item.panel(panel === item.id, close)}</Fragment>
      ))}
      {panel === "Calendar" && <Calendar onClose={close} />}
      {dialog && (
        <SystemDialog
          saver={dialog === "saver"}
          wallpaper={wallpaper.url}
          onClose={() => setDialog(null)}
        />
      )}
      {notice && (
        <div role="status" className="desktop-only menu-notice">
          {notice}
        </div>
      )}
    </>
  );
}
