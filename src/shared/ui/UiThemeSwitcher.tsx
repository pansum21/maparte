import { useUiTheme, type UiThemeMode } from "@/core/uiTheme";

const OPTIONS: Array<{ id: UiThemeMode; icon: string; label: string; title: string }> = [
  { id: "light", icon: "☀", label: "Light", title: "Light · ClipCut Studio Pearlescent" },
  { id: "medium", icon: "◐", label: "Medium", title: "Medium · Zen Linen" },
  { id: "dark", icon: "☾", label: "Dark", title: "Dark · ClipCut Matte Dark" },
];

export default function UiThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useUiTheme();

  return (
    <div
      className={`ui-theme-switcher${compact ? " is-compact" : ""}`}
      role="group"
      aria-label="Interface theme"
    >
      {OPTIONS.map((opt) => {
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            className={`ui-theme-pill${active ? " is-active" : ""}`}
            onClick={() => setMode(opt.id)}
            aria-pressed={active}
            title={opt.title}
          >
            <span aria-hidden="true">{opt.icon}</span>
            {!compact && <span className="ui-theme-pill__label">{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
