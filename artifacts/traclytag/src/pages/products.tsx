import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  useListProducts,
  getListProductsQueryKey,
  useCreateProduct,
  useDeleteProduct,
  useGetCurrentUser,
  useListCompanies,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { Trash2, Plus, Package, CalendarIcon, Upload, Loader2, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, ChevronsUpDown, Search, Filter, Download, Edit, X } from "lucide-react";
import { format } from "date-fns";
import { exportXlsx } from "@/lib/csv";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

const productSchema = z.object({
  skuId: z.string().min(1, "SKU ID required"),
  name: z.string().min(1, "Name required"),
  skuSize: z.string().min(1, "SKU size required"),
  marketedBy: z.string().min(1, "Marketed by required"),
  sapDescription: z.string().optional().or(z.literal("")),
  gtin: z.string().regex(/^\d{13,14}$/, "GTIN must be 13–14 digits"),
  mrp: z.coerce.number().positive("MRP must be positive"),
  registrationNo: z.string().optional().or(z.literal("")),
  l1Size: z.coerce.number().int().min(0),
  l2Size: z.coerce.number().int().min(0),
  shipperSize: z.coerce.number().int().min(0),
  cautionLogoUrl: z
    .string()
    .url("Must be a URL")
    .optional()
    .or(z.literal("")),
  productLogoUrl: z
    .string()
    .url("Must be a URL")
    .optional()
    .or(z.literal("")),
  labelPdfUrl: z.string().url("Must be a URL").optional().or(z.literal("")),
  expiryDate: z.date({ required_error: "Expiry date is required" }),
  companyId: z.coerce.number().optional(),
});

type ProductForm = z.infer<typeof productSchema>;

type SortKey = "name" | "gst" | "mrp" | "shipperSize";
const PER_PAGE = 10;

export default function Products() {
  const [, setLocation] = useLocation();
  const { data: currentUser } = useGetCurrentUser();
  const isMaster = currentUser?.role === "master" || currentUser?.role === "super_master";
  const { data: companies = [] } = useListCompanies({ query: { enabled: isMaster } } as any);

  const { data: products = [], isLoading } = useListProducts();
  const createProduct = useCreateProduct();
  const deleteProduct = useDeleteProduct();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Search and filter states
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All Categories");
  const [showFilters, setShowFilters] = useState(false);
  const [filterMarketedBy, setFilterMarketedBy] = useState("All");
  const [minMrp, setMinMrp] = useState("");
  const [maxMrp, setMaxMrp] = useState("");

  // v2 presentation state (client-side sort + pagination; nothing is sent to the API)
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const popRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showFilters) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setShowFilters(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowFilters(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showFilters]);

  // Dynamically derive categories and marketed-by values from existing products
  const availableCategories = Array.from(
    new Set(
      products
        .map((p: any) => p.packagingType || p.unit)
        .filter((cat: any): cat is string => Boolean(cat && String(cat).trim()))
    )
  );

  const availableMarketedBy = Array.from(
    new Set(
      products
        .map((p: any) => p.marketedBy)
        .filter((m: any): m is string => Boolean(m && String(m).trim()))
    )
  );

  const activeFilterCount = [
    Boolean(search),
    category !== "All Categories",
    filterMarketedBy !== "All",
    Boolean(minMrp),
    Boolean(maxMrp),
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setSearch("");
    setCategory("All Categories");
    setFilterMarketedBy("All");
    setMinMrp("");
    setMaxMrp("");
  };

  const filteredProducts = products.filter((product: any) => {
    const companyGstin = (product as any).companyGstin || 
      companies.find((c: any) => c.id === product.companyId)?.gstin || 
      (currentUser as any)?.companyGstin || 
      (currentUser as any)?.company?.gstin || 
      "";
    const matchesSearch =
      !search ||
      product.skuId.toLowerCase().includes(search.toLowerCase()) ||
      product.name.toLowerCase().includes(search.toLowerCase()) ||
      (product.gtin && product.gtin.toLowerCase().includes(search.toLowerCase())) ||
      (companyGstin && companyGstin.toLowerCase().includes(search.toLowerCase())) ||
      (product.marketedBy && product.marketedBy.toLowerCase().includes(search.toLowerCase()));

    const productCategory = product.packagingType || product.unit || "";
    const matchesCategory =
      category === "All Categories" || productCategory.toLowerCase() === category.toLowerCase();

    const matchesMarketedBy =
      filterMarketedBy === "All" || product.marketedBy === filterMarketedBy;

    const numMrp = Number(product.mrp);
    const matchesMinMrp = !minMrp || numMrp >= Number(minMrp);
    const matchesMaxMrp = !maxMrp || numMrp <= Number(maxMrp);

    return matchesSearch && matchesCategory && matchesMarketedBy && matchesMinMrp && matchesMaxMrp;
  });

  const handleExportXlsx = () => {
    if (!filteredProducts.length) {
      toast.error("No products to export");
      return;
    }
    const exportRows = filteredProducts.map((p: any) => {
      const gstin = p.companyGstin || 
        companies.find((c: any) => c.id === p.companyId)?.gstin || 
        (currentUser as any)?.companyGstin || 
        (currentUser as any)?.company?.gstin || 
        "-";
      return {
        "SKU ID": p.skuId,
        "Product Name": p.name,
        "Company GST / GTIN": gstin !== "-" ? gstin : (p.gtin || "-"),
        "MRP (INR)": p.mrp ? `₹${Number(p.mrp).toFixed(2)}` : "-",
        "Marketed By": p.marketedBy || "-",
        "Packaging Type": p.packagingType || p.unit || "-",
        "Weight / Volume": p.weightValue ? `${p.weightValue} ${p.weightUnit || ""}` : "-",
        "Pack (L1 / Shipper)": `${p.l1Size ?? 0} / ${p.shipperSize ?? 0}`,
        "HSN Code": p.hsnCode || "-",
        "Registration No": p.registrationNo || "-",
      };
    });
    exportXlsx(`products-master-${format(new Date(), "yyyy-MM-dd")}`, exportRows);
    toast.success(`Exported ${exportRows.length} product(s) to Excel`);
  };

  const handleUpload = (fieldName: "cautionLogoUrl" | "productLogoUrl" | "labelPdfUrl") => {
    const input = document.createElement("input");
    input.type = "file";
    if (fieldName === "labelPdfUrl") {
      input.accept = ".pdf";
    } else {
      input.accept = "image/*";
    }
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      setUploadingField(fieldName);

      const formData = new FormData();
      formData.append("file", file);

      try {
        const response = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || "Failed to upload file");
        }

        const data = await response.json();
        const absoluteUrl = window.location.origin + data.url;
        form.setValue(fieldName, absoluteUrl);
        toast.success("File uploaded successfully");
      } catch (error: any) {
        toast.error(error.message || "Error uploading file");
      } finally {
        setUploadingField(null);
      }
    };
    input.click();
  };

  const form = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      skuId: "",
      name: "",
      skuSize: "",
      marketedBy: "",
      sapDescription: "",
      gtin: "",
      mrp: 0,
      registrationNo: "",
      l1Size: 0,
      l2Size: 100,
      shipperSize: 0,
      cautionLogoUrl: "",
      productLogoUrl: "",
      labelPdfUrl: "",
      expiryDate: undefined as any,
      companyId: undefined,
    },
  });

  const onSubmit = (values: ProductForm) => {
    const payload = {
      ...values,
      companyId: isMaster ? values.companyId : undefined,
      sapDescription: values.sapDescription || undefined,
      registrationNo: values.registrationNo || undefined,
      cautionLogoUrl: values.cautionLogoUrl || undefined,
      productLogoUrl: values.productLogoUrl || undefined,
      labelPdfUrl: values.labelPdfUrl || undefined,
      expiryDate: format(values.expiryDate, "yyyy-MM-dd"),
    };
    createProduct.mutate(
      { data: payload },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getListProductsQueryKey(),
          });
          toast.success("Product created");
          setIsCreateOpen(false);
          form.reset();
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || "Failed to create product");
        },
      },
    );
  };

  const handleDelete = (id: number) => {
    deleteProduct.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getListProductsQueryKey(),
          });
          toast.success("Product deleted");
        },
        onError: (error: any) => {
          toast.error(
            error?.data?.error || "Failed to delete product (it may be in use)",
          );
        },
      },
    );
  };

  // ---- v2 presentation helpers (client-side only: sort + paginate the same filtered list) ----
  const gstOf = (product: any) =>
    (product as any).companyGstin ||
    companies.find((c: any) => c.id === product.companyId)?.gstin ||
    (currentUser as any)?.companyGstin ||
    (currentUser as any)?.company?.gstin;

  const sortedProducts = sortKey
    ? [...filteredProducts].sort((a: any, b: any) => {
        const va = sortKey === "gst" ? String(gstOf(a) || a.gtin || "") : sortKey === "name" ? String(a.name || "") : Number(a[sortKey] ?? 0);
        const vb = sortKey === "gst" ? String(gstOf(b) || b.gtin || "") : sortKey === "name" ? String(b.name || "") : Number(b[sortKey] ?? 0);
        return (typeof va === "string" ? va.localeCompare(vb as string) : (va as number) - (vb as number)) * sortDir;
      })
    : filteredProducts;
  const totalPages = Math.max(1, Math.ceil(sortedProducts.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedProducts.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);
  const advancedCount = [filterMarketedBy !== "All", Boolean(minMrp), Boolean(maxMrp)].filter(Boolean).length;
  const clearAdvanced = () => {
    setFilterMarketedBy("All");
    setMinMrp("");
    setMaxMrp("");
  };
  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      if (sortDir === 1) setSortDir(-1);
      else {
        setSortKey(null);
        setSortDir(1);
      }
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };
  const SortHead = ({ k, label, right }: { k: SortKey; label: string; right?: boolean }) => (
    <th className={right ? "r" : undefined} aria-sort={sortKey === k ? (sortDir === 1 ? "ascending" : "descending") : undefined}>
      <button type="button" className={cn("srt", sortKey === k && "on")} onClick={() => toggleSort(k)}>
        {label}
        {sortKey === k ? (sortDir === 1 ? <ChevronUp /> : <ChevronDown />) : <ChevronsUpDown />}
      </button>
    </th>
  );
  const fmt = new Intl.NumberFormat("en-IN");
  const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="ari-pg sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        <nav className="bc" aria-label="Breadcrumb">
          <a href="#">Master Data</a>
          <ChevronRight />
          <span>Products</span>
        </nav>
        <div className="ph-r">
          <div>
            <h1>Products</h1>
            <p>Manage product master data and GS1 compliance parameters.</p>
          </div>
          <div className="ph-a">
            <button type="button" className="btn" onClick={() => setLocation("/products/new")}>
              <Plus /> Add product
            </button>
          </div>
        </div>
      </header>

      <section className="body ent">
        <div className="tb">
          <label className="srch">
            <Search />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by SKU, Name, GTIN or GST..."
              aria-label="Search products"
            />
          </label>
          <div className="sel">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              aria-label="Category"
            >
              <option value="All Categories">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <ChevronDown />
          </div>
          <div className="pop" ref={popRef}>
            <button
              type="button"
              className={cn("btn2", (showFilters || advancedCount > 0) && "on")}
              onClick={() => setShowFilters(!showFilters)}
              title="Toggle Advanced Filters"
              aria-expanded={showFilters}
            >
              <Filter /> Filters {advancedCount > 0 && <span className="cnt">{advancedCount}</span>}
            </button>
            {showFilters && (
              <div className="popm" role="dialog" aria-label="Advanced filters">
                <h4>Advanced filters</h4>
                <div className="fld">
                  <label htmlFor="flt-mb">Marketed By</label>
                  <div className="sel">
                    <select id="flt-mb" value={filterMarketedBy} onChange={(e) => { setFilterMarketedBy(e.target.value); setPage(1); }}>
                      <option value="All">All Marketed Entities</option>
                      {availableMarketedBy.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <ChevronDown />
                  </div>
                </div>
                <div className="two">
                  <div className="fld">
                    <label htmlFor="flt-min">Min MRP (₹)</label>
                    <input id="flt-min" className="inp" type="number" value={minMrp} onChange={(e) => { setMinMrp(e.target.value); setPage(1); }} placeholder="Min" />
                  </div>
                  <div className="fld">
                    <label htmlFor="flt-max">Max MRP (₹)</label>
                    <input id="flt-max" className="inp" type="number" value={maxMrp} onChange={(e) => { setMaxMrp(e.target.value); setPage(1); }} placeholder="Max" />
                  </div>
                </div>
                <div className="pf">
                  {advancedCount > 0 ? (
                    <button type="button" className="lnk" onClick={clearAdvanced}>
                      <X /> Clear All Filters
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="button" className="btn" style={{ height: 36 }} onClick={() => setShowFilters(false)}>
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
          <span className="sp" />
          <button type="button" className="btn2" onClick={handleExportXlsx}>
            <Download /> <span>Export XLSX ({filteredProducts.length})</span>
          </button>
        </div>

        {advancedCount > 0 && (
          <div className="chips">
            {filterMarketedBy !== "All" && (
              <span className="chip">
                <em>Marketed By:</em> {filterMarketedBy}
                <button type="button" onClick={() => setFilterMarketedBy("All")} title="Remove"><X /></button>
              </span>
            )}
            {minMrp && (
              <span className="chip">
                <em>Min MRP (₹):</em> {minMrp}
                <button type="button" onClick={() => setMinMrp("")} title="Remove"><X /></button>
              </span>
            )}
            {maxMrp && (
              <span className="chip">
                <em>Max MRP (₹):</em> {maxMrp}
                <button type="button" onClick={() => setMaxMrp("")} title="Remove"><X /></button>
              </span>
            )}
            <button type="button" className="lnk" onClick={clearAdvanced}>
              <X /> Clear All Filters
            </button>
          </div>
        )}

        <div className="tw">
          <table className="tbl">
            <thead>
              <tr>
                <SortHead k="name" label="Name · SKU" />
                <SortHead k="gst" label="GST / GTIN" />
                <SortHead k="mrp" label="MRP" right />
                <SortHead k="shipperSize" label="Pack (L1/Shipper)" right />
                <th className="r"><span className="vh">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td><div className="nm"><div><span className="sk" style={{ width: 200 }} /><span className="sk" style={{ width: 90, height: 8, marginTop: 8 }} /></div></div></td>
                    <td><span className="sk" style={{ width: 120 }} /></td>
                    <td className="r"><span className="sk" style={{ width: 64, marginLeft: "auto" }} /></td>
                    <td className="r"><span className="sk" style={{ width: 54, marginLeft: "auto" }} /></td>
                    <td />
                  </tr>
                ))
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={5} className="et">
                    <div className="empty">
                      <div className="ei"><Package /></div>
                      <p>No products yet</p>
                      <span>Add your first product to start generating GS1 codes.</span>
                      <button type="button" className="btn" onClick={() => setLocation("/products/new")}><Plus /> Add product</button>
                    </div>
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No products found matching criteria</p>
                      <span>Try a different search or remove a filter.</span>
                      <button type="button" className="btn2" onClick={clearAllFilters}><X /> Clear filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((product: any) => {
                  const displayGstGtin = gstOf(product) || product.gtin || "-";
                  const open = () => setLocation(`/products/${product.id}/edit`);
                  return (
                    <tr key={product.id} className="rw" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === "Enter") open(); }}>
                      <td>
                        <div className="nm">
                          {product.productLogoUrl && <img className="lg" src={product.productLogoUrl} alt="" />}
                          <div>
                            <b>{product.name}</b>
                            <span className="sku">{product.skuId}</span>
                          </div>
                        </div>
                      </td>
                      <td><span className="mono">{displayGstGtin}</span></td>
                      <td className="r">₹{inr.format(Number(product.mrp))}</td>
                      <td className="r"><span className="pk">{fmt.format(product.l1Size ?? 0)}<i>/</i>{fmt.format(product.shipperSize ?? 0)}</span></td>
                      <td>
                        <div className="ra">
                          <button type="button" className="ib" title="Edit product" aria-label={`Edit ${product.name}`} onClick={(e) => { e.stopPropagation(); open(); }}>
                            <Edit />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {!isLoading && filteredProducts.length > 0 && (
            <div className="pgr">
              <span>
                Showing <b>{(safePage - 1) * PER_PAGE + 1}–{Math.min(sortedProducts.length, safePage * PER_PAGE)}</b> of <b>{fmt.format(sortedProducts.length)}</b> products
              </span>
              <div className="pgb">
                <button type="button" className="pgn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} title="Previous"><ChevronLeft /></button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                  <button type="button" key={n} className={cn("pgn", n === safePage && "on")} onClick={() => setPage(n)} aria-current={n === safePage ? "page" : undefined}>
                    {n}
                  </button>
                ))}
                <button type="button" className="pgn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} title="Next"><ChevronRight /></button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Technical footnote (static text: "System Status: Optimal", "Last Sync: 2m ago", "© 2026 TracelyTag Systems Inc.") — hidden in redesign.
      <div className="mt-8 flex items-center justify-between border-t border-[#E2E8F0] pt-6 text-[10px] text-[#737686] uppercase tracking-widest font-semibold">…</div>
      */}
    </div>
  );
}

