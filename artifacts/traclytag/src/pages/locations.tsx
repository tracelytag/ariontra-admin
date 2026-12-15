import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import {
  useListLocations,
  getListLocationsQueryKey,
  useCreateLocation,
  useDeleteLocation,
  useGetCurrentUser,
  useListCompanies,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import {
  Plus, MapPin, Pencil, Trash2, Search, Download, RotateCcw, Factory, Warehouse, Barcode, AlertTriangle,
  ChevronLeft, ChevronRight, ChevronUp, ChevronDown, ChevronsUpDown,
} from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import { ComboBox } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { usePkgLimits, PkgLimitStrip } from "@/components/pkg/PkgLimits"; // client screens page 4

/*
 * UI redesign v4 (see UI-REDESIGN.md). Same API calls (list / delete), same Add / Edit routes, same rules.
 * Replaced the v1 screen (blue theme, static "Active" badge, dead filter and download buttons). Counts, chips, sorting
 * and CSV are worked out in the browser from the loaded list. The old create popup code was never shown and is kept below.
 */

const locationSchema = z.object({
  locationType: z.string().min(1, "Type is required"),
  uniqueName: z.string().min(1, "Unique name is required"),
  locationName: z.string().min(1, "Location name is required"),
  contactNo: z.string().min(1, "Contact number is required"),
  address: z.string().min(1, "Address is required"),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
});

type LocationForm = z.infer<typeof locationSchema>;

export default function Locations() {
  const [, setLocation] = useLocation();
  const { data: currentUser } = useGetCurrentUser();
  const isMaster = currentUser?.role === "master" || currentUser?.role === "super_master";
  const { data: companies = [] } = useListCompanies({ query: { enabled: isMaster } } as any);
  const { data: locations = [], isLoading } = useListLocations();
  const createLocation = useCreateLocation();
  const deleteLocation = useDeleteLocation();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const form = useForm<LocationForm>({
    resolver: zodResolver(locationSchema),
    defaultValues: {
      locationType: "Warehouse",
      uniqueName: "",
      locationName: "",
      contactNo: "",
      address: "",
      city: "",
      state: "",
    },
  });

  const onSubmit = (values: LocationForm) => {
    createLocation.mutate(
      { data: values },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getListLocationsQueryKey(),
          });
          toast.success("Location created");
          setIsCreateOpen(false);
          form.reset();
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || "Failed to create location");
        },
      },
    );
  };

  const handleDelete = (id: number) => {
    deleteLocation.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getListLocationsQueryKey(),
          });
          toast.success("Location deleted");
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || "Failed to delete location");
        },
      },
    );
  };


  // ---- v4 presentation state and derived data ----
  const [search, setSearch] = useState("");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [chip, setChip] = useState("all");
  const [sortKey, setSortKey] = useState("");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<any | null>(null);

  const PER_PAGE = 10;
  const nfmt = new Intl.NumberFormat("en-IN");
  const list = locations as any[];
  const companyName = (id: number | null | undefined) => (companies as any[]).find((c: any) => c.id === id)?.name as string | undefined;
  const isType = (l: any, t: string) => String(l.locationType || "").toLowerCase() === t.toLowerCase();
  const typeNames = Array.from(new Set(list.map((l) => String(l.locationType || "")).filter(Boolean)));
  const initials = (name: string) => String(name || "").slice(0, 2).toUpperCase() || "-";
  const toneOf = (name: string) => "t" + ((Array.from(name || "").reduce((a, c) => a + c.charCodeAt(0), 0) % 3) + 1);

  const filtered = list.filter((l) => {
    const q = search.trim().toLowerCase();
    const okSearch = !q || [l.locationName, l.uniqueName, l.city, l.state, l.contactNo, l.address, l.gln, companyName(l.companyId)].some((v) => String(v || "").toLowerCase().includes(q));
    const okCompany = companyFilter === "all" || (companyFilter === "none" ? !l.companyId : String(l.companyId) === companyFilter);
    const okChip = chip === "all" || (chip === "gln" ? !!l.gln : isType(l, chip));
    return okSearch && okCompany && okChip;
  });
  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const val = (l: any) =>
      sortKey === "name" ? String(l.locationName || "").toLowerCase()
      : sortKey === "type" ? String(l.locationType || "").toLowerCase()
      : sortKey === "city" ? String(l.city || "").toLowerCase()
      : String(companyName(l.companyId) || "").toLowerCase();
    return [...filtered].sort((a, b) => val(a).localeCompare(val(b)) * sortDir);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sortKey, sortDir]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
  const pageList = (pages: number, cur: number) => {
    const out: (number | "…")[] = [];
    for (let n = 1; n <= pages; n++) {
      if (pages <= 7 || n === 1 || n === pages || Math.abs(n - cur) <= 1) out.push(n);
      else if (out[out.length - 1] !== "…") out.push("…");
    }
    return out;
  };
  const toggleSort = (k: string) => {
    if (sortKey === k) setSortDir((d) => (d === 1 ? -1 : 1));
    else { setSortKey(k); setSortDir(1); }
  };
  const SortHead = ({ k, label }: { k: string; label: string }) => (
    <th>
      <button type="button" className={cn("srt", sortKey === k && "on")} onClick={() => toggleSort(k)}>
        {label}
        {sortKey === k ? (sortDir === 1 ? <ChevronUp /> : <ChevronDown />) : <ChevronsUpDown />}
      </button>
    </th>
  );

  const withGln = list.filter((l) => !!l.gln).length;
  const kpis = [
    { label: "Locations", value: list.length, note: isMaster ? "All companies" : "In your company", icon: MapPin },
    { label: "Factories", value: list.filter((l) => isType(l, "Factory")).length, note: "Where products are made", icon: Factory },
    { label: "Warehouses", value: list.filter((l) => isType(l, "Warehouse")).length, note: "Where stock is kept", icon: Warehouse },
    { label: "With GLN", value: withGln, note: "13-digit GS1 number added", icon: Barcode },
  ];
  const chipDefs = [
    { k: "all", label: "All", n: list.length },
    ...typeNames.map((t) => ({ k: t, label: t, n: list.filter((l) => l.locationType === t).length })),
    { k: "gln", label: "With GLN", n: withGln },
  ];
  const companyOptions = [
    { value: "all", label: "All companies", isAll: true },
    { value: "none", label: "No company" },
    ...[...(companies as any[])].sort((a, b) => String(a.name).localeCompare(String(b.name))).map((c) => ({ value: String(c.id), label: c.name })),
  ];
  const resetAll = () => { setSearch(""); setCompanyFilter("all"); setChip("all"); setPage(1); };

  const csvCell = (v: unknown) => {
    let t = v === undefined || v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t) && !/^\+?[\d\s()-]+$/.test(t)) t = "'" + t;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const handleExportCsv = () => {
    if (sorted.length === 0) { toast.error("Nothing to export"); return; }
    const lines = [["Name", "Type", "Unique ID", "GLN", "Contact no.", "Address", "City", "State", ...(isMaster ? ["Company"] : [])].map(csvCell).join(",")];
    for (const l of sorted) {
      lines.push([l.locationName, l.locationType, l.uniqueName, l.gln, l.contactNo, l.address, l.city, l.state, ...(isMaster ? [companyName(l.companyId) || ""] : [])].map(csvCell).join(","));
    }
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `locations_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${nfmt.format(sorted.length)} locations`);
  };
  const colSpan = isMaster ? 6 : 5;
  // Client screens page 4: plants = locations (screens only).
  const pkgLim = usePkgLimits();
  const plantsFull = !!pkgLim.plants?.full;
  const goNew = () => setLocation("/locations/new");

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v4: eyebrow instead of the breadcrumb (the dead "Admin Terminal" link was href="#"). */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Master data</span>
              {/* Was: "Factory Location" / "Manage physical company nodes, warehouses, and assembly lines." */}
              <h1>Locations</h1>
              <p>Factories, warehouses and other sites {isMaster ? "of every company" : "of your company"}.</p>
            </div>
            <div className="ph-a">
              <button type="button" className="btn2" onClick={handleExportCsv} disabled={isLoading}>
                <Download /> <span>Export CSV ({sorted.length})</span>
              </button>
              {/* Was: "Add Factory" */}
              <button type="button" className="btn" onClick={goNew} disabled={plantsFull} title={plantsFull ? "Your package's plants limit is full" : undefined}><Plus /> Add location</button>
            </div>
          </div>
          <PkgLimitStrip use={pkgLim.plants} one="plant" many="plants" />

          <section className="kpis" aria-label="Overview">
            {kpis.map((k) => (
              <div className="kpi" key={k.label}>
                <i className="ki" aria-hidden="true"><k.icon /></i>
                <span>{k.label}</span>
                {isLoading ? <span className="sk" style={{ width: 48, height: 22 }} /> : <b>{nfmt.format(k.value)}</b>}
                <small title={k.note}>{isLoading ? " " : k.note}</small>
              </div>
            ))}
          </section>
        </div>
      </header>

      <section className="body ent">
        <div className="tb">
          <label className="srch s3">
            <Search />
            <input
              type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search name, unique ID, city or contact" aria-label="Search locations"
            />
          </label>
          {isMaster && (
            <div className="tbp">
              <ComboBox
                ariaLabel="Company" options={companyOptions} value={companyFilter}
                onChange={(v) => { setCompanyFilter(v); setPage(1); }}
                placeholder="All companies" searchPlaceholder="Search company..." countNoun="companies" countNounOne="company" emptyText="No companies found"
              />
            </div>
          )}
          <button type="button" className="btn2" onClick={resetAll} title="Reset filters"><RotateCcw /> Reset</button>
        </div>

        <div className="fbar">
          <div className="chips2">
            {chipDefs.map((c) => (
              <button type="button" key={c.k} className={cn(chip === c.k && "on")} onClick={() => { setChip(c.k); setPage(1); }}>
                {c.label} <em>{c.n}</em>
              </button>
            ))}
          </div>
        </div>

        <div className="tw3">
          <table className="tbl tbl3">
            <colgroup>
              {isMaster ? (
                <><col style={{ width: "26%" }} /><col style={{ width: "12%" }} /><col style={{ width: "17%" }} /><col style={{ width: "21%" }} /><col style={{ width: "15%" }} /><col style={{ width: "9%" }} /></>
              ) : (
                <><col style={{ width: "30%" }} /><col style={{ width: "13%" }} /><col style={{ width: "21%" }} /><col style={{ width: "27%" }} /><col style={{ width: "9%" }} /></>
              )}
            </colgroup>
            <thead>
              <tr>
                <SortHead k="name" label="Location" />
                <SortHead k="type" label="Type" />
                <th>Contact</th>
                <SortHead k="city" label="Address" />
                {isMaster && <SortHead k="company" label="Company" />}
                <th className="r"><span className="vh">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} aria-hidden="true"><td colSpan={colSpan}><span className="sk" style={{ width: "70%" }} /></td></tr>
                ))
              ) : list.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="et">
                    <div className="empty">
                      <div className="ei"><MapPin /></div>
                      <p>No locations yet</p>
                      <span>Add your factories and warehouses to use them in batches and reports.</span>
                      <button type="button" className="btn" disabled={plantsFull} onClick={goNew}><Plus /> Add location</button>
                    </div>
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan={colSpan} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No locations match your search</p>
                      <span>Try a different search or remove a filter.</span>
                      <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((location: any) => {
                  const cName = companyName(location.companyId);
                  return (
                    <tr key={location.id}>
                      <td>
                        <div className="nm">
                          <span className={cn("ini", toneOf(location.locationName))} aria-hidden="true">{initials(location.locationName)}</span>
                          <div>
                            <b title={location.locationName}>{location.locationName}</b>
                            <span className="meta"><span className="sku">{location.uniqueName}</span></span>
                          </div>
                        </div>
                      </td>
                      <td><span className="catc">{location.locationType}</span></td>
                      <td>
                        <div className="two-l">
                          <span className="mono-s">{location.contactNo || "—"}</span>
                          {location.gln && <span className="mono-s" title="GLN">GLN {location.gln}</span>}
                        </div>
                      </td>
                      <td>
                        <div className="two-l">
                          <span title={location.address}>{location.address}</span>
                          <span className="mono-s">{[location.city, location.state].filter(Boolean).join(", ")}</span>
                        </div>
                      </td>
                      {isMaster && (
                        <td>{cName ? <span className="catc" title={cName}>{cName}</span> : <span className="muted">System / Global</span>}</td>
                      )}
                      <td>
                        <div className="ra on">
                          <button type="button" className="ib" onClick={() => setLocation(`/locations/${location.id}/edit`)} title="Edit" aria-label={`Edit ${location.locationName}`}><Pencil /></button>
                          <button type="button" className="ib dl" onClick={() => setDeleting(location)} title="Delete" aria-label={`Delete ${location.locationName}`}><Trash2 /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && sorted.length > 0 && (
          <div className="pgr">
            <span>Showing <b>{(safePage - 1) * PER_PAGE + 1}–{Math.min(sorted.length, safePage * PER_PAGE)}</b> of <b>{nfmt.format(sorted.length)}</b> locations</span>
            <div className="pgb">
              <button type="button" className="pgn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} title="Previous"><ChevronLeft /></button>
              {pageList(totalPages, safePage).map((n, i) =>
                n === "…" ? <span key={`e${i}`} className="pge">…</span> : (
                  <button type="button" key={n} className={cn("pgn", n === safePage && "on")} onClick={() => setPage(n)} aria-current={n === safePage ? "page" : undefined}>{n}</button>
                )
              )}
              <button type="button" className="pgn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} title="Next"><ChevronRight /></button>
            </div>
          </div>
        )}
      </section>

      {/* Delete popup (same DELETE call; the old one had no warning text beyond the name) */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <AlertDialogContent className="ari-pg ari-dlg dgd sm:max-w-[540px] w-[calc(100vw-56px)] p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <AlertDialogHeader className="dlg-h text-left space-y-0">
            <div>
              <AlertDialogTitle asChild><h3><AlertTriangle />Delete {deleting?.locationName}?</h3></AlertDialogTitle>
              <AlertDialogDescription asChild><p>This removes the location for good and cannot be undone.</p></AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setDeleting(null)}>Cancel</button>
            <button
              type="button" className="btn danger" disabled={deleteLocation.isPending}
              onClick={() => { if (deleting) { handleDelete(deleting.id); setDeleting(null); } }}
            >
              <Trash2 /> Delete
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
