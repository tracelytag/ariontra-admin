/**
 * ARIONTRA redesign — shared pickers (presentation only, no data/API logic).
 * Styles live in src/styles/ari-v2.css under the .ari-pg scope.
 *  - DateField: type DD/MM/YYYY or pick from a 4-step calendar (Range › Year › Month › Day) that opens on the day view.
 *  - ComboBox: searchable single-select list (name + optional sub text, keyboard ↑ ↓ Enter Esc).
 *  - SelectMenu: styled single-select list.
 * Popovers render inline (no portal) so the .ari-pg styles apply.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Calendar as CalendarIcon, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Info, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** Local (not UTC) yyyy-MM-dd */
export const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromIso = (s: string) => new Date(`${s}T00:00:00`);
const toDMY = (d?: Date | null) => (d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}` : "");
const maskDMY = (raw: string) => {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  let o = d.slice(0, 2);
  if (d.length > 2) o += "/" + d.slice(2, 4);
  if (d.length > 4) o += "/" + d.slice(4);
  return o;
};
const parseDMY = (s: string): Date | null => {
  const m = s.trim().match(/^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{4})$/);
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3];
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
};

/** Close a popover on outside mousedown or Escape. */
function useDismiss(open: boolean, ref: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, ref, close]);
}

/** Keep an open popover visible: scroll the nearest .sheet-sc so its bottom fits. */
function useKeepInView(open: boolean, menuRef: React.RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    if (!open || !menuRef.current) return;
    const menu = menuRef.current;
    const sc = menu.closest(".sheet-sc") as HTMLElement | null;
    if (!sc) return;
    const prevPad = sc.style.paddingBottom;
    sc.style.paddingBottom = "380px";
    const limit = sc.getBoundingClientRect().bottom - 12;
    const r = menu.getBoundingClientRect();
    if (r.bottom > limit) sc.scrollTop += r.bottom - limit;
    return () => {
      sc.style.paddingBottom = prevPad;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ...deps]);
}

type Step = "range" | "year" | "month" | "day";

function Calendar({ value, onPick, isDisabled }: { value?: Date | null; onPick: (d: Date | null) => void; isDisabled?: (d: Date) => boolean }) {
  const base = value || new Date();
  const [step, setStep] = useState<Step>("day");
  const [y, setY] = useState(base.getFullYear());
  const [m, setM] = useState(base.getMonth());
  const [rs, setRs] = useState(Math.floor(base.getFullYear() / 10) * 10);
  const today = new Date();
  const todayIso = toIso(today);
  const valIso = value ? toIso(value) : "";
  const dis = (d: Date) => Boolean(isDisabled && isDisabled(d));

  const nav = (k: number) => {
    if (step === "day") {
      const n = new Date(y, m + k, 1);
      setY(n.getFullYear());
      setM(n.getMonth());
    } else if (step === "month") setY(y + k);
    else if (step === "year") setRs(rs + 10 * k);
    else setRs(rs + 60 * k);
  };
  const up = () => setStep(step === "day" ? "month" : step === "month" ? "year" : "range");

  let title = "";
  let body: ReactNode = null;
  if (step === "day") {
    title = `${MONTHS_FULL[m]} ${y}`;
    const start = new Date(y, m, 1).getDay();
    const n = new Date(y, m + 1, 0).getDate();
    body = (
      <>
        <div className="dp-wk">{WEEKDAYS.map((w) => <span key={w}>{w}</span>)}</div>
        <div className="dp-g7">
          {Array.from({ length: start }).map((_, i) => <span key={`p${i}`} />)}
          {Array.from({ length: n }, (_, i) => new Date(y, m, i + 1)).map((d) => {
            const s = toIso(d);
            const off = dis(d);
            return (
              <button type="button" key={s} disabled={off} onClick={() => onPick(d)} className={cn("dp-d", s === valIso && "sel", s === todayIso && "today")}>
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </>
    );
  } else if (step === "month") {
    title = String(y);
    body = (
      <div className="dp-g3">
        {MONTHS.map((name, i) => {
          // a month is unavailable only if every day in it is disabled (check first and last day)
          const off = dis(new Date(y, i, 1)) && dis(new Date(y, i + 1, 0));
          const cur = value && value.getFullYear() === y && value.getMonth() === i;
          return (
            <button type="button" key={name} disabled={off} className={cn("dp-c", cur && "sel")} onClick={() => { setM(i); setStep("day"); }}>
              {name}
            </button>
          );
        })}
      </div>
    );
  } else if (step === "year") {
    const b = Math.floor(rs / 10) * 10;
    title = `${b} – ${b + 9}`;
    body = (
      <div className="dp-g3 yr">
        {Array.from({ length: 10 }, (_, i) => b + i).map((yy) => {
          const off = dis(new Date(yy, 0, 1)) && dis(new Date(yy, 11, 31));
          return (
            <button type="button" key={yy} disabled={off} className={cn("dp-c", value?.getFullYear() === yy && "sel", yy === today.getFullYear() && "now")} onClick={() => { setY(yy); setStep("month"); }}>
              {yy}
            </button>
          );
        })}
      </div>
    );
  } else {
    const b = Math.floor(rs / 10) * 10 - 20;
    title = `${b} – ${b + 59}`;
    body = (
      <div className="dp-g3 rg">
        {Array.from({ length: 6 }, (_, i) => b + i * 10).map((r) => (
          <button type="button" key={r} className={cn("dp-c", value && value.getFullYear() >= r && value.getFullYear() <= r + 9 && "sel")} onClick={() => { setRs(r); setStep("year"); }}>
            {r} – {r + 9}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="dp">
      <div className="dp-crumbs">
        {(["range", "year", "month", "day"] as Step[]).map((s, i) => (
          <span key={s} style={{ display: "contents" }}>
            {i > 0 && <span className="dp-sep">›</span>}
            <button type="button" className={cn("dp-cr", step === s && "on")} onClick={() => setStep(s)}>
              {s[0].toUpperCase() + s.slice(1)}
            </button>
          </span>
        ))}
      </div>
      <div className="dp-h">
        <button type="button" className="dp-nav" onClick={() => nav(-1)} aria-label="Previous"><ChevronLeft /></button>
        <button type="button" className="dp-t" onClick={up}>{title}{step !== "range" && <ChevronUp />}</button>
        <button type="button" className="dp-nav" onClick={() => nav(1)} aria-label="Next"><ChevronRight /></button>
      </div>
      {body}
      <div className="dp-f">
        <button type="button" className="dp-today" disabled={dis(today)} onClick={() => onPick(new Date(today.getFullYear(), today.getMonth(), today.getDate()))}>Today</button>
        {value && <button type="button" className="dp-clear" onClick={() => onPick(null)}>Clear</button>}
      </div>
    </div>
  );
}

export interface DateFieldProps {
  value?: Date | null;
  onChange: (d: Date | null) => void;
  /** Same rule the old picker used, e.g. (d) => d > new Date() */
  isDisabled?: (d: Date) => boolean;
  /** Message shown when a typed date hits isDisabled */
  disabledMessage?: string;
  invalid?: boolean;
  ariaLabel?: string;
  id?: string;
  onBlur?: () => void;
  /** Help text shown under the field when there is no typing error */
  hint?: ReactNode;
}

export function DateField({ value, onChange, isDisabled, disabledMessage, invalid, ariaLabel, id, onBlur, hint }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(toDMY(value));
  const [err, setErr] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useDismiss(open, wrap, () => setOpen(false));
  useKeepInView(open, menu);

  // keep the text in sync when the value changes from outside (calendar, form reset)
  const valKey = value ? toIso(value) : "";
  useEffect(() => {
    setText(toDMY(value));
    setErr(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valKey]);

  const commit = () => {
    const s = text.trim();
    if (!s) {
      setErr(null);
      if (value) onChange(null);
      return;
    }
    const d = parseDMY(s);
    if (!d) return setErr("Enter a valid date as DD/MM/YYYY");
    if (isDisabled && isDisabled(d)) return setErr(disabledMessage || "This date is not allowed");
    setErr(null);
    if (!value || toIso(d) !== toIso(value)) onChange(d);
  };

  return (
    <div className={cn("pkr", open && "open")} ref={wrap}>
      <div className={cn("in trg dti", (invalid || err) && "bad")}>
        <input
          id={id}
          inputMode="numeric"
          maxLength={10}
          placeholder="DD/MM/YYYY"
          aria-label={ariaLabel}
          aria-invalid={Boolean(invalid || err) || undefined}
          value={text}
          onChange={(e) => {
            setText(maskDMY(e.target.value));
            if (err) setErr(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              setText(toDMY(value));
              setErr(null);
            }
          }}
          onBlur={() => {
            commit();
            onBlur?.();
          }}
        />
        <button type="button" className="dti-b" onClick={() => setOpen(!open)} title="Open calendar" aria-label="Open calendar" aria-expanded={open}>
          <CalendarIcon />
        </button>
      </div>
      {open && (
        <div className="pkm" ref={menu}>
          <Calendar
            value={value}
            isDisabled={isDisabled}
            onPick={(d) => {
              setOpen(false);
              setErr(null);
              onChange(d);
            }}
          />
        </div>
      )}
      {err ? <p className="erm"><Info /> {err}</p> : hint ? <p className="hlp">{hint}</p> : null}
    </div>
  );
}

export interface PickOption {
  value: string;
  label: string;
  sub?: string;
  tag?: string;
  /** "bad" = red tag (e.g. Expired) */
  tagTone?: "bad";
  /** The "All …" option: not counted in the footer */
  isAll?: boolean;
}

export function ComboBox({ options, value, onChange, placeholder, searchPlaceholder = "Search...", countNoun = "items", countNounOne, emptyText = "No results found", invalid, ariaLabel, className }: {
  options: PickOption[];
  value?: string;
  onChange: (v: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  countNoun?: string;
  countNounOne?: string;
  emptyText?: string;
  invalid?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [act, setAct] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useDismiss(open, wrap, () => setOpen(false));
  useKeepInView(open, menu);
  const cur = options.find((o) => o.value === value);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s) || (o.sub || "").toLowerCase().includes(s)) : options;
  }, [q, options]);
  useEffect(() => setAct(0), [q, open]);
  useEffect(() => {
    listRef.current?.querySelector(".cb-o.act")?.scrollIntoView({ block: "nearest" });
  }, [act]);
  const pick = (v: string) => {
    setOpen(false);
    onChange(v);
  };
  // Footer count ignores the "All …" option: "3 batches" or "1 of 3 batches"
  const realTotal = options.filter((o) => !o.isAll).length;
  const realShown = list.filter((o) => !o.isAll).length;
  const noun = (n: number) => (n === 1 ? countNounOne || countNoun : countNoun);
  const footer = realShown === realTotal ? `${realTotal} ${noun(realTotal)}` : `${realShown} of ${realTotal} ${countNoun}`;
  return (
    <div className={cn("pkr", open && "open", className)} ref={wrap}>
      <button type="button" className={cn("in trg", invalid && "bad")} onClick={() => { setQ(""); setOpen(!open); }} aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}>
        {cur ? (
          <span className="v cv"><b>{cur.label}</b>{cur.tag && <em className={cn("pk-tag", cur.tagTone)}>{cur.tag}</em>}{cur.sub && <i>{cur.sub}</i>}</span>
        ) : (
          <span className="phd">{placeholder}</span>
        )}
        <ChevronDown />
      </button>
      {open && (
        <div className="pkm cb" ref={menu}>
          <label className="cb-s">
            <Search />
            <input
              autoFocus
              value={q}
              placeholder={searchPlaceholder}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setAct((a) => Math.min(list.length - 1, a + 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
                else if (e.key === "Enter") { e.preventDefault(); if (list[act]) pick(list[act].value); }
              }}
            />
          </label>
          <div className="cb-l" role="listbox" ref={listRef}>
            {list.length ? (
              list.map((o, i) => (
                <button type="button" role="option" aria-selected={o.value === value} key={o.value} className={cn("cb-o", o.value === value && "sel", i === act && "act")} onMouseEnter={() => setAct(i)} onClick={() => pick(o.value)}>
                  <span><b>{o.label}{o.tag && <em className={cn("pk-tag", o.tagTone)}>{o.tag}</em>}</b>{o.sub && <i>{o.sub}</i>}</span>
                  {o.value === value && <Check />}
                </button>
              ))
            ) : (
              <div className="cb-e">{emptyText}</div>
            )}
          </div>
          <div className="cb-f">{footer}</div>
        </div>
      )}
    </div>
  );
}

export function SelectMenu({ options, value, onChange, placeholder, emptyText = "No options", invalid, ariaLabel }: {
  options: PickOption[];
  value?: string;
  onChange: (v: string) => void;
  placeholder: string;
  emptyText?: string;
  invalid?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useDismiss(open, wrap, () => setOpen(false));
  useKeepInView(open, menu);
  const cur = options.find((o) => o.value === value);
  return (
    <div className={cn("pkr", open && "open")} ref={wrap}>
      <button type="button" className={cn("in trg", invalid && "bad")} onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}>
        {cur ? (
          <span className="v">{cur.label}{cur.tag && <em className="pk-tag">{cur.tag}</em>}</span>
        ) : (
          <span className="phd">{placeholder}</span>
        )}
        <ChevronDown />
      </button>
      {open && (
        <div className="pkm sl" role="listbox" ref={menu}>
          {options.length ? (
            options.map((o) => (
              <button type="button" role="option" aria-selected={o.value === value} key={o.value} className={cn("cb-o", o.value === value && "sel")} onClick={() => { setOpen(false); onChange(o.value); }}>
                <span>{o.label}{o.tag && <em className="pk-tag">{o.tag}</em>}</span>
                {o.value === value && <Check />}
              </button>
            ))
          ) : (
            <div className="cb-e">{emptyText}</div>
          )}
        </div>
      )}
    </div>
  );
}
