import { useState, useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { useLeaveConfirm } from "@/components/ari/LeaveConfirm";
import {
  useGetCurrentUser,
  useGetMyCompany,
  useCreateProduct,
  useListCompanies,
  getListProductsQueryKey,
  useListProducts,
  customFetch,
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Package,
  FileText,
  Layers,
  CloudUpload,
  Flame,
  Skull,
  Leaf,
  Snowflake,
  Ban,
  Loader2,
  Trash2,
  Plus,
  Save,
  Lock,
  Info,
  ArrowLeft,
  Check,
  Upload,
  ChevronDown,
  ChevronRight,
  PencilLine,
  Image as ImageIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ComboBox, SelectMenu } from "@/components/ari/pickers";
import { Textarea } from "@/components/ui/textarea";

const productSchema = z.object({
  skuId: z.string().min(1, "SKU ID required"),
  name: z.string().min(1, "Product name must be entered"),
  skuSize: z.string().optional().or(z.literal("")),
  marketedBy: z.string().min(1, "Marketed by required"),
  sapDescription: z.string().optional().or(z.literal("")),
  mrp: z.coerce.number().positive("MRP must be positive"),
  registrationNo: z.string().optional().or(z.literal("")),
  hsnCode: z.string().optional().or(z.literal("")),
  gstRate: z.coerce.number().min(0).max(100).optional().or(z.null()),
  unit: z.string().optional().or(z.literal("")),
  weightValue: z.coerce.number().min(0).optional().or(z.null()),
  weightUnit: z.string().optional().or(z.literal("")),
  packagingType: z.string().optional().or(z.literal("")),
  shelfLifeDays: z.coerce.number().int().min(0).optional().or(z.null()),
  countryOfOrigin: z.string().default("IND"),
  isGs1Compliant: z.boolean().default(false),
  l1Size: z.coerce.number().int().min(0),
  l2Size: z.coerce.number().int().min(0),
  shipperSize: z.coerce.number().int().min(0),
  cautionLogoUrl: z.string().optional().or(z.literal("")),
  productLogoUrl: z.string().optional().or(z.literal("")),
  labelPdfUrl: z.string().optional().or(z.literal("")),
  expiryDate: z.date({ required_error: "Expiry date is required" }),
  companyId: z.coerce.number().optional(),
});

import { usePackagingHierarchyVisibility } from "@/hooks/use-packaging-hierarchy-visibility";
import { useConfirmAlerts, requestMultipleConfirmations } from "@/hooks/useConfirmAlerts";

type ProductForm = z.infer<typeof productSchema>;

export default function NewProduct() {
  const { id: idStr } = useParams<{ id?: string }>();
  const id = idStr ? parseInt(idStr, 10) : undefined;
  const isEdit = id !== undefined;

  const { confirmCount } = useConfirmAlerts();
  const { data: currentUser } = useGetCurrentUser();
  const isSuperMaster = currentUser?.role === "super_master";
  const isMaster = currentUser?.role === "master" || currentUser?.role === "super_master";
  // v4 (owner, 2026-12-08): the Official GS1 / Standardized choice is for Super Master, Master, Admin and Manager (was: Super Master only). The API already accepts it from any role.
  const canPickGs1 = isSuperMaster || isMaster || currentUser?.role === "admin" || currentUser?.role === "client_admin";
  const { data: myCompany } = useGetMyCompany({ query: { enabled: !isMaster } } as any);
  const { data: companies = [] } = useListCompanies();
  const { data: products = [] } = useListProducts();
  const product = products.find(p => p.id === id);

  const { data: marketedByList = [] } = useQuery<any[]>({
    queryKey: ["/api/marketed-by"],
    queryFn: async () => {
      try {
        return await customFetch<any[]>("/api/marketed-by");
      } catch {
        return [];
      }
    },
  });

  const createProduct = useCreateProduct();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  // Local/UI Mock States for layout alignment
  const [antidote, setAntidote] = useState("");
  const [leafletPdf, setLeafletPdf] = useState<{ name: string; url: string } | null>(null);
  // Final QC (14/12/2026): the side steps show which section is on screen (presentation only).
  const [activeSec, setActiveSec] = useState("ident");
  useEffect(() => {
    const keys = ["ident", "reg", "pack", "assets"];
    const onScroll = (e?: Event) => {
      const els = keys.map((k) => document.getElementById(`pf-${k}`)).filter(Boolean) as HTMLElement[];
      if (!els.length) return;
      const sc = e?.target instanceof HTMLElement ? e.target : null;
      // At the bottom of the page the last section is the current one, even if it is short.
      if (sc && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) return setActiveSec(els[els.length - 1].id.replace("pf-", ""));
      let cur = els[0];
      for (const el of els) if (el.getBoundingClientRect().top < 220) cur = el;
      setActiveSec(cur.id.replace("pf-", ""));
    };
    document.addEventListener("scroll", onScroll, true);
    return () => document.removeEventListener("scroll", onScroll, true);
  }, []);
  const [shipperQty, setShipperQty] = useState("");
  const [palletQty, setPalletQty] = useState("");
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const { hidePackagingHierarchy } = usePackagingHierarchyVisibility();

  // Track dirty state of sections
  const [dirtySections, setDirtySections] = useState<Record<string, boolean>>({});

  const markSectionDirty = (sectionName: string) => {
    setDirtySections((prev) => ({ ...prev, [sectionName]: true }));
  };

  const markSectionClean = (sectionName: string) => {
    setDirtySections((prev) => ({ ...prev, [sectionName]: false }));
  };

  const hasAnyDirtySection = Object.values(dirtySections).some(Boolean);

  // Prevent closing tab/window or navigating away if any section has unconfirmed edits
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isEdit && hasAnyDirtySection) {
        e.preventDefault();
        e.returnValue = "You have unsaved edited changes! Please confirm or save your changes before leaving.";
        return e.returnValue;
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isEdit, hasAnyDirtySection]);

  // Final QC (14/12/2026): styled confirm instead of the browser's window.confirm. Same rule: asks only when a section has unsaved edits.
  // Was: window.confirm("You have unconfirmed changes in one or more sections! Are you sure you want to leave without saving?")
  const leave = useLeaveConfirm();
  const confirmNavigation = (targetPath: string) => {
    if (isEdit && hasAnyDirtySection) {
      leave.ask(() => setLocation(targetPath));
      return;
    }
    setLocation(targetPath);
  };

  const form = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      skuId: "",
      name: "",
      skuSize: "",
      marketedBy: "",
      sapDescription: "",
      mrp: 0,
      registrationNo: "",
      hsnCode: "",
      gstRate: 18,
      unit: "Piece",
      weightValue: 0,
      weightUnit: "g",
      packagingType: "Bottle",
      shelfLifeDays: 365,
      countryOfOrigin: "IND",
      isGs1Compliant: false,
      l1Size: 0,
      l2Size: 0,
      shipperSize: 0,
      // Owner (14/12/2026): a new product starts with no caution logo chosen. Was: "Flammable".
      cautionLogoUrl: "",
      productLogoUrl: "",
      labelPdfUrl: "",
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      companyId: undefined,
    },
  });

  const watchName = form.watch("name");

  // Owner (14/12/2026): on Edit, changing any editable field (not only an upload) marks its section "Unsaved changes",
  // so the "Leave without saving?" confirm also protects typed edits. Upload marking below is unchanged.
  useEffect(() => {
    if (!isEdit) return;
    const SECTION_OF: Record<string, string> = {
      sapDescription: "Product Identification",
      cautionLogoUrl: "Regulatory Information",
      l1Size: "Packaging Hierarchy",
      shipperSize: "Packaging Hierarchy",
      productLogoUrl: "Digital Assets",
      labelPdfUrl: "Digital Assets",
    };
    const sub = form.watch((_v, info) => {
      if (info.type === "change" && info.name && SECTION_OF[info.name]) markSectionDirty(SECTION_OF[info.name]);
    });
    return () => sub.unsubscribe();
  }, [isEdit, form]);

  useEffect(() => {
    if (isEdit && product) {
      form.reset({
        skuId: product.skuId || "",
        name: product.name || "",
        skuSize: product.skuSize || "",
        marketedBy: product.marketedBy || "",
        sapDescription: product.sapDescription || "",
        mrp: product.mrp ?? 0,
        registrationNo: product.registrationNo || "",
        hsnCode: product.hsnCode || "",
        gstRate: product.gstRate ?? 18,
        unit: product.unit || "Piece",
        weightValue: product.weightValue ?? 0,
        weightUnit: product.weightUnit || "g",
        packagingType: product.packagingType || "Bottle",
        shelfLifeDays: product.shelfLifeDays ?? 365,
        countryOfOrigin: product.countryOfOrigin || "IND",
        isGs1Compliant: product.isGs1Compliant ?? false,
        l1Size: product.l1Size ?? 0,
        l2Size: product.l2Size ?? 100,
        shipperSize: product.shipperSize ?? 0,
        // Final QC (14/12/2026): a product with no caution logo showed "Flammable" as chosen, and saving the page wrote
        // "Flammable" into it. Now an empty value shows no tile chosen and stays empty. Was: product.cautionLogoUrl || "Flammable"
        cautionLogoUrl: product.cautionLogoUrl || "",
        productLogoUrl: product.productLogoUrl || "",
        labelPdfUrl: product.labelPdfUrl || "",
        expiryDate: product.expiryDate ? new Date(product.expiryDate) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        companyId: product.companyId ?? undefined,
      });
      setDirtySections({});
    }
  }, [product, isEdit]);

  useEffect(() => {
    if (isEdit) return;
    const generatedSku = (watchName || "")
      .toUpperCase()
      .replace(/[^A-Z0-9\s-]/g, "")
      .trim()
      .replace(/[\s-]+/g, "-");
    form.setValue("skuId", generatedSku, { shouldValidate: true });
  }, [watchName, form, isEdit]);

  const watchL1Size = Number(form.watch("l1Size")) || 0;
  const watchShipperSize = Number(form.watch("shipperSize")) || 0;
  const watchCautionLogo = form.watch("cautionLogoUrl");

  const handleUpload = (fieldName: "productLogoUrl" | "labelPdfUrl" | "leafletPdf") => {
    const input = document.createElement("input");
    input.type = "file";
    if (fieldName === "labelPdfUrl" || fieldName === "leafletPdf") {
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

        if (fieldName === "leafletPdf") {
          setLeafletPdf({ name: file.name, url: absoluteUrl });
        } else {
          form.setValue(fieldName, absoluteUrl);
        }
        if (isEdit) markSectionDirty("Digital Assets");
        toast.success(`${file.name} uploaded successfully`);
      } catch (error: any) {
        toast.error(error.message || "Error uploading file");
      } finally {
        setUploadingField(null);
      }
    };
    input.click();
  };

  const getPayload = () => {
    const values = form.getValues();
    const derivedSkuSize = values.weightValue && Number(values.weightValue) > 0 
      ? `${values.weightValue} ${values.unit || "Piece"}` 
      : (values.unit || "Piece");

    const toNum = (val: any, fallback: number | null = null): number | null => {
      if (val === undefined || val === null || String(val).trim() === "") return fallback;
      const num = Number(val);
      return isNaN(num) ? fallback : num;
    };

    return {
      ...values,
      mrp: toNum(values.mrp, 0)!,
      gstRate: toNum(values.gstRate, null),
      weightValue: toNum(values.weightValue, null),
      shelfLifeDays: toNum(values.shelfLifeDays, null),
      l1Size: toNum(values.l1Size, 0)!,
      l2Size: toNum(values.l2Size, 0)!,
      shipperSize: toNum(values.shipperSize, 0)!,
      skuSize: values.skuSize || derivedSkuSize,
      unit: values.unit || "Piece",
      weightUnit: values.weightUnit || "g",
      isGs1Compliant: canPickGs1 ? values.isGs1Compliant : false,
      companyId: isMaster ? (values.companyId ? Number(values.companyId) : undefined) : currentUser?.companyId || 1,
      sapDescription: values.sapDescription || undefined,
      registrationNo: values.registrationNo || undefined,
      cautionLogoUrl: values.cautionLogoUrl || undefined,
      productLogoUrl: values.productLogoUrl || undefined,
      labelPdfUrl: values.labelPdfUrl || undefined,
      expiryDate: values.expiryDate ? format(values.expiryDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"),
    };
  };

  const handleSaveSection = async (sectionName: string) => {
    if (!isEdit || !id) return;
    const confirmed = await requestMultipleConfirmations(confirmCount, sectionName);
    if (!confirmed) return;

    const payload = getPayload();

    try {
      const res = await fetch(`/api/products/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to update ${sectionName}`);
      }
      queryClient.invalidateQueries({
        queryKey: getListProductsQueryKey(),
      });
      // Owner (14/12/2026): a section save sends the whole product (same PUT as before), so every section is saved now.
      // Was: markSectionClean(sectionName) — other edited sections kept saying "Unsaved changes" although they were saved.
      setDirtySections({});
      toast.success(`${sectionName} saved successfully`);
    } catch (error: any) {
      toast.error(error.message || `Failed to update ${sectionName}`);
    }
  };

  const onSubmit = (values: ProductForm) => {
    if (isMaster && !values.companyId) {
      toast.error("Please select a company to allocate this product to.");
      return;
    }

    const payload = getPayload();

    if (isEdit) {
      fetch(`/api/products/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(async (res) => {
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || "Failed to update product");
          }
          queryClient.invalidateQueries({
            queryKey: getListProductsQueryKey(),
          });
          setDirtySections({});
          toast.success("Product updated successfully");
          setLocation("/products");
        })
        .catch((error) => {
          toast.error(error.message || "Failed to update product");
        });
    } else {
      createProduct.mutate(
        { data: payload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({
              queryKey: getListProductsQueryKey(),
            });
            toast.success("Product created successfully");
            setLocation("/products");
          },
          onError: (error: any) => {
            toast.error(error?.data?.error || "Failed to create product");
          },
        }
      );
    }
  };

  // ---------- v2 presentation helpers (no change to data or API) ----------
  const UNIT_OPTIONS: [string, string][] = [["Piece", "Piece (Pc)"], ["Box", "Box (Bx)"], ["Bottle", "Bottle (Bt)"], ["Pack", "Pack (Pk)"], ["Can", "Can (Cn)"], ["Drum", "Drum (Dr)"], ["Bag", "Bag (Bg)"], ["Carton", "Carton (Ct)"]];
  const WEIGHT_OPTIONS: [string, string][] = [["g", "Grams (g)"], ["kg", "Kilograms (kg)"], ["ml", "Millilitres (ml)"], ["l", "Litres (L)"], ["mg", "Milligrams (mg)"]];
  const CAUTION_OPTIONS = [
    { name: "N/A", label: "N/A", icon: Ban, cls: "ban" },
    { name: "Flammable", label: "Flammable", icon: Flame, cls: "flame" },
    { name: "Toxic", label: "Toxic", icon: Skull, cls: "skull" },
    // Final QC: sentence-case labels on screen; the saved value (name) is unchanged.
    { name: "Eco-Hazard", label: "Eco hazard", icon: Leaf, cls: "leaf" },
    { name: "Cold Chain", label: "Cold chain", icon: Snowflake, cls: "snow" },
  ];
  const nfmt = new Intl.NumberFormat("en-IN");
  const toPos = (v: any) => {
    const n = parseInt(String(v ?? ""), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const watchCompanyId = form.watch("companyId");
  const selectedCompany: any = companies.find((c: any) => c.id === watchCompanyId);
  const companyGstValue = isMaster
    ? selectedCompany?.gstin || (currentUser as any)?.companyGstin || (currentUser as any)?.company?.gstin || myCompany?.gstin || ""
    : myCompany?.gstin || (currentUser as any)?.companyGstin || (currentUser as any)?.company?.gstin || "";
  const fileName = (url?: string) => (url ? url.split("/").pop() : "");

  // QR calculator (display only, not saved). Shippers sit inside pallets, so QR codes are counted once: the larger need is the total.
  const qPerShipper = toPos(watchL1Size);
  const shippersPerPallet = toPos(watchShipperSize);
  const reqShippers = toPos(shipperQty);
  const reqPallets = toPos(palletQty);
  const qrForShippers = reqShippers * qPerShipper;
  const qrForPallets = reqPallets * shippersPerPallet * qPerShipper;
  const qrTotal = Math.max(qrForShippers, qrForPallets);
  const qrReady = (reqShippers > 0 && qPerShipper > 0) || (reqPallets > 0 && qPerShipper > 0 && shippersPerPallet > 0);

  const fieldErr = (name: keyof ProductForm) => Boolean((form.formState.errors as any)[name]);

  const SectionHead = ({ n, title, sub, saveAs }: { n?: number; title: string; sub?: string; saveAs?: string }) => (
    <div className="fs-h">
      {n ? <span className="fs-n">{n}</span> : null}
      <div className="fs-t">
        <h3>{title}</h3>
        {sub ? <p>{sub}</p> : null}
      </div>
      {isEdit && saveAs && dirtySections[saveAs] && <span className="dirty">Unsaved changes</span>}
      {isEdit && saveAs && (
        <button type="button" className="btn-gh" onClick={() => handleSaveSection(saveAs)}>
          {/* Final QC: "Save section", as on Edit company / location. Was: "Save". */}
          <Save /> Save section
        </button>
      )}
    </div>
  );

  const cautionTiles = (
    <FormField
      control={form.control}
      name="cautionLogoUrl"
      render={({ field }) => (
        <FormItem className="ff full">
          {!isEdit && <FormLabel className="fl">Caution logo</FormLabel>}
          <div className="cts" role="radiogroup" aria-label="Caution logo">
            {CAUTION_OPTIONS.map((logo) => {
              const Icon = logo.icon;
              const isActive = watchCautionLogo === logo.name;
              return (
                <button key={logo.name} type="button" role="radio" aria-checked={isActive} className={cn("ct", isActive && "on")} onClick={() => field.onChange(logo.name)}>
                  <span className={cn("cti", logo.cls)}><Icon /></span>
                  <span>{logo.label}</span>
                </button>
              );
            })}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const packingRatio = (
    <>
      <div className="ratio">
        <span className="rt-l">1 Shipper</span>
        <span className="rt-eq">=</span>
        <FormField
          control={form.control}
          name="l1Size"
          render={({ field }) => (
            <FormItem className="in sm">
              <FormControl>
                <input type="number" inputMode="numeric" aria-label="QR codes per shipper" placeholder="10" {...field} value={field.value ?? ""} />
              </FormControl>
            </FormItem>
          )}
        />
        <span className="rt-u">QR codes</span>
      </div>
      <div className="ratio">
        <span className="rt-l">1 Pallet</span>
        <span className="rt-eq">=</span>
        <FormField
          control={form.control}
          name="shipperSize"
          render={({ field }) => (
            <FormItem className="in sm">
              <FormControl>
                <input type="number" inputMode="numeric" aria-label="Shippers per pallet" placeholder="20" {...field} value={field.value ?? ""} />
              </FormControl>
            </FormItem>
          )}
        />
        <span className="rt-u">Shippers</span>
        {qPerShipper > 0 && shippersPerPallet > 0 && <span className="rt-x">= {nfmt.format(qPerShipper * shippersPerPallet)} QR codes</span>}
      </div>
    </>
  );

  const qrCalculator = (
    <div className="sub">
      <h4>QR calculator</h4>
      <p className="subp">Enter what you need — the total QR count shows on the right.</p>
      <div className="grid2">
        <div className="ff">
          <label className="fl" htmlFor="req-shippers">Shipper request</label>
          <div className="in suf">
            <input id="req-shippers" type="number" inputMode="numeric" placeholder="Enter quantity" value={shipperQty} onChange={(e) => setShipperQty(e.target.value)} />
            <span className="af">shippers</span>
          </div>
          <p className="hlp">How many shippers do you need?</p>
        </div>
        <div className="ff">
          <label className="fl" htmlFor="req-pallets">Pallet request</label>
          <div className="in suf">
            <input id="req-pallets" type="number" inputMode="numeric" placeholder="Enter quantity" value={palletQty} onChange={(e) => setPalletQty(e.target.value)} />
            <span className="af">pallets</span>
          </div>
          <p className="hlp">How many pallets do you need?</p>
        </div>
      </div>
    </div>
  );

  const qrCard = (
    <div className="card rc">
      <div className="rc-h"><span>QR codes needed</span></div>
      <div className={cn("rbig", !qrReady && "dim")}>{qrReady ? nfmt.format(qrTotal) : "—"}</div>
      <p className="rsub">{qrReady ? "Total QR codes to generate" : "Enter shipper or pallet quantity"}</p>
      <div className={cn("rl", qrReady && qrForShippers >= qrForPallets && "win")}>
        <span>{nfmt.format(reqShippers)} shippers</span>
        <b>{reqShippers && qPerShipper ? `${nfmt.format(qrForShippers)} QR` : "—"}</b>
      </div>
      <div className={cn("rl", qrReady && qrForPallets > qrForShippers && "win")}>
        <span>
          {nfmt.format(reqPallets)} pallets <small>{reqPallets && shippersPerPallet ? `(${nfmt.format(reqPallets * shippersPerPallet)} shippers)` : ""}</small>
        </span>
        <b>{reqPallets && qPerShipper && shippersPerPallet ? `${nfmt.format(qrForPallets)} QR` : "—"}</b>
      </div>
      {reqShippers > 0 && reqPallets > 0 && qPerShipper > 0 && shippersPerPallet > 0 && (
        <p className="rwhy">Shippers are packed inside pallets, so QR codes are counted once — the larger number is the total.</p>
      )}
      <div className="rr"><span>1 shipper</span><b>{qPerShipper ? `${nfmt.format(qPerShipper)} QR` : "—"}</b></div>
      <div className="rr"><span>1 pallet</span><b>{qPerShipper && shippersPerPallet ? `${nfmt.format(qPerShipper * shippersPerPallet)} QR` : "—"}</b></div>
      <p className="rfoot">For reference only · not saved</p>
    </div>
  );

  const logoUpload = (
    <FormField
      control={form.control}
      name="productLogoUrl"
      render={({ field }) => (
        <FormItem className="ff">
          <label className="fl">Product logo <span className="opt">SVG or PNG</span></label>
          {field.value ? (
            <div className="dz has">
              <span className="dzp"><img src={field.value} alt="Product logo" /></span>
              <span className="dzt"><b className="nm">{fileName(field.value)}</b><small>Uploaded</small></span>
              <button type="button" className="ib rm" onClick={() => field.onChange("")} title="Remove" aria-label="Remove product logo"><Trash2 /></button>
            </div>
          ) : (
            <button type="button" className={cn("dz", uploadingField === "productLogoUrl" && "busy")} onClick={() => handleUpload("productLogoUrl")} disabled={uploadingField === "productLogoUrl"}>
              <span className="dzi">{uploadingField === "productLogoUrl" ? <span className="spin dk" /> : <ImageIcon />}</span>
              <span className="dzt">
                <b>{uploadingField === "productLogoUrl" ? "Uploading..." : "Drag or click to upload"}</b>
                <small>SVG or PNG</small>
              </span>
            </button>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const fileRow = (label: string, name: string | undefined, onUpload: () => void, onRemove: () => void, busy: boolean) => (
    <div className="ff">
      <label className="fl">{label}</label>
      <div className={cn("frow", name && "up", busy && "busy")}>
        <span className="fi2"><FileText /></span>
        <span className="fn">{busy ? "Uploading..." : name ? (<><b>{name}</b><small>Uploaded</small></>) : "No file selected"}</span>
        {name ? (
          <button type="button" className="ib rm" onClick={onRemove} title="Remove" aria-label={`Remove ${label}`}><Trash2 /></button>
        ) : (
          <button type="button" className="btn2 sm" onClick={onUpload} disabled={busy}>
            {busy ? <span className="spin" /> : <Upload />} Upload
          </button>
        )}
      </div>
    </div>
  );

  const labelRow = (
    <FormField
      control={form.control}
      name="labelPdfUrl"
      render={({ field }) => fileRow("Label PDF", fileName(field.value) || undefined, () => handleUpload("labelPdfUrl"), () => field.onChange(""), uploadingField === "labelPdfUrl")}
    />
  );
  const leafletRow = fileRow("Leaflet PDF", leafletPdf?.name, () => handleUpload("leafletPdf"), () => setLeafletPdf(null), uploadingField === "leafletPdf");

  const sapField = (withLabel: boolean) => (
    <FormField
      control={form.control}
      name="sapDescription"
      render={({ field }) => (
        <FormItem className="ff full">
          {withLabel && <FormLabel className="fl">SAP description</FormLabel>}
          <div className="in ta">
            <FormControl>
              <textarea rows={3} placeholder="Technical system description from SAP ERP..." aria-label="SAP description" {...field} value={field.value ?? ""} />
            </FormControl>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const sectionDone = {
    ident: Boolean(form.watch("name")) && (!isMaster || Boolean(watchCompanyId)),
    reg: Boolean(form.watch("registrationNo") || form.watch("marketedBy")),
    pack: Boolean(form.watch("hsnCode")) && (hidePackagingHierarchy || (qPerShipper > 0 && shippersPerPallet > 0)),
    assets: Boolean(form.watch("productLogoUrl") || form.watch("labelPdfUrl")),
  };
  const SECTIONS: [keyof typeof sectionDone, string][] = [["ident", "Product identification"], ["reg", "Regulatory information"], ["pack", "Tax & packaging"], ["assets", "Digital assets"]];
  const goTo = (key: string) => document.getElementById(`pf-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const dd = (label: string, value: any, opts: { mono?: boolean; full?: boolean } = {}) => (
    <div className={cn("dd", opts.full && "full")}>
      <dt>{label}</dt>
      <dd className={opts.mono ? "mono" : undefined}>{value ? String(value) : <span className="nil">Not set</span>}</dd>
    </div>
  );
  const optLabel = (opts: [string, string][], v?: string) => opts.find((o) => o[0] === v)?.[1] || v || "";

  return (
    <Form {...form}>
      {leave.dialog}
      <form onSubmit={form.handleSubmit(onSubmit)} className="ari-pg f3 sheet-sc" noValidate>
        <span className="glow a" aria-hidden="true"></span>
        <span className="glow b" aria-hidden="true"></span>

        {/* Header (sticky) */}
        <header className="ph sticky">
          {/* v3 (owner, 2026-12-07): breadcrumb kept (it is the way back to Products); the dead "Master Data" link (href="#") is now plain text. Was:
          <a href="#">Master Data</a>
          */}
          <nav className="bc" aria-label="Breadcrumb">
            <span>Master data</span>
            <ChevronRight />
            <a href="/products" onClick={(e) => { e.preventDefault(); confirmNavigation("/products"); }}>Products</a>
            <ChevronRight />
            <span>{isEdit ? product?.name || "Edit product" : "Add product"}</span>
          </nav>
          <div className="ph-r">
            <div>
              {/* Was: "Edit Product Master Data" / "Add Product Master Data" */}
              <h1>{isEdit ? "Edit product" : "Add product"}</h1>
              {/* Was: "Update product specifications and GS1 parameters using section save buttons." /
                  "Populate GS1 compliant product specifications for unique serialization tagging." */}
              <p>
                {isEdit
                  ? "Only a few details can change. Save one section, or all at once."
                  : "The details printed on labels and used when you generate codes."}
              </p>
            </div>
            <div className="ph-a">
              {!isEdit && <span className="rqn"><i className="rq">*</i> Required</span>}
              <button type="button" className="btn2" onClick={() => confirmNavigation("/products")}>
                {/* Final QC: "Cancel" on every Add page (Company, Location, Marketed by, Generate codes use it). Was: "Discard". */}
                {isEdit ? (<><ArrowLeft /> Back to products</>) : "Cancel"}
              </button>
              {isEdit ? (
                <>
                  {/* Final QC (14/12/2026): label says what it does next to the per-section "Save" buttons (same submit). Was: "Update product". */}
                  <button type="submit" className="btn"><Save /> Save all changes</button>
                </>
              ) : (
                <button type="submit" className="btn" disabled={createProduct.isPending}>
                  {createProduct.isPending ? <span className="spin lt" /> : <Save />} Save product
                </button>
              )}
            </div>
          </div>
        </header>

        <section className="body">
          <div className="flay">
            <div className="fcol">
              {!isEdit ? (
                <>
                  {/* 1 — Product identification */}
                  <section className="card fs" id="pf-ident">
                    <SectionHead n={1} title="Product identification" sub="Company, compliance mode and core product details" />
                    <div className="fs-b">
                      <div className="grid2">
                        {isMaster && (
                          <FormField
                            control={form.control}
                            name="companyId"
                            render={({ field }) => {
                              const missing = form.formState.isSubmitted && !form.watch("companyId");
                              return (
                                <FormItem className={cn("ff", missing && "er")}>
                                  <FormLabel className="fl">Company <i className="rq">*</i></FormLabel>
                                  {/* v3: native <select> replaced by the shared ComboBox (same values: company id; same onChange → Number). */}
                                  <ComboBox
                                    ariaLabel="Company"
                                    placeholder="Select company"
                                    searchPlaceholder="Search companies..."
                                    countNoun="companies"
                                    countNounOne="company"
                                    value={field.value?.toString() ?? ""}
                                    onChange={(v) => { field.onChange(Number(v)); field.onBlur(); }}
                                    options={companies.map((company: any) => ({ value: company.id.toString(), label: company.name }))}
                                  />
                                  <FormMessage />
                                  {missing && <p className="erm"><Info /> Company must be selected</p>}
                                </FormItem>
                              );
                            }}
                          />
                        )}
                        <div className="ff">
                          <label className="fl" htmlFor="pf-gst">Company GST</label>
                          <div className="in">
                            <input id="pf-gst" className="mono" value={companyGstValue} readOnly placeholder="Selected company GST" />
                          </div>
                        </div>
                        {!isMaster && <div />}

                        <FormField
                          control={form.control}
                          name="isGs1Compliant"
                          render={({ field }) => (
                            <FormItem className="ff full">
                              <FormLabel className="fl">Serialization compliance mode</FormLabel>
                              {canPickGs1 ? (
                                <div className="mc" role="radiogroup" aria-label="Serialization compliance mode">
                                  {[
                                    { v: false, t: "Standardized compliance", d: "Generates secure non-GS1 serial codes" },
                                    { v: true, t: "Official GS1 compliant", d: "Requires GTIN or Company GST" },
                                  ].map((o) => (
                                    <label key={String(o.v)} className={cn("mcc", field.value === o.v && "on")}>
                                      <input type="radio" name="isGs1Compliant" checked={field.value === o.v} onChange={() => field.onChange(o.v)} />
                                      <span className="mcr" />
                                      <span><b>{o.t}</b><small>{o.d}</small></span>
                                    </label>
                                  ))}
                                </div>
                              ) : (
                                <div className="mc one">
                                  <div className="mcc on ro">
                                    <span className="mcr" />
                                    <span><b>Standardized compliance</b><small>Generates secure non-GS1 serial codes</small></span>
                                  </div>
                                </div>
                              )}
                              {/* v4: shown because Edit product locks the mode after saving. */}
                              <p className="hlp">Cannot be changed after saving.</p>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="name"
                          render={({ field }) => (
                            <FormItem className={cn("ff full", fieldErr("name") && "er")}>
                              <FormLabel className="fl">Product name <i className="rq">*</i></FormLabel>
                              <div className="in">
                                <FormControl><input placeholder="Enter formal product commercial name" {...field} /></FormControl>
                              </div>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="skuId"
                          render={({ field }) => (
                            <FormItem className="ff">
                              <FormLabel className="fl">SKU ID</FormLabel>
                              <div className="in">
                                <FormControl><input className="mono" readOnly placeholder="Automatically generated from product name" {...field} /></FormControl>
                              </div>
                              {form.formState.errors.skuId && form.watch("name") ? <FormMessage /> : <p className="hlp">Generated from the product name.</p>}
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="unit"
                          render={({ field }) => (
                            <FormItem className="ff">
                              <FormLabel className="fl">Packaging type</FormLabel>
                              {/* v3: native <select> replaced by the shared SelectMenu (same UNIT_OPTIONS values, same "Piece" default). */}
                              <SelectMenu
                                ariaLabel="Packaging type"
                                placeholder="Select packaging type"
                                value={field.value || "Piece"}
                                onChange={(v) => field.onChange(v)}
                                options={UNIT_OPTIONS.map(([v, l]) => ({ value: v, label: l }))}
                              />
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <div className="ff">
                          <label className="fl" htmlFor="pf-wval">Weight / volume</label>
                          <div className="in grp">
                            <FormField
                              control={form.control}
                              name="weightValue"
                              render={({ field }) => (
                                <input id="pf-wval" type="number" inputMode="decimal" placeholder="e.g. 500" {...field} value={field.value ?? ""} />
                              )}
                            />
                            <div className="gsel">
                              <FormField
                                control={form.control}
                                name="weightUnit"
                                render={({ field }) => (
                                  // v3: native <select> replaced by the shared SelectMenu (same WEIGHT_OPTIONS values, same "g" default).
                                  <SelectMenu
                                    ariaLabel="Weight / volume unit"
                                    placeholder="Unit"
                                    value={field.value || "g"}
                                    onChange={(v) => field.onChange(v)}
                                    options={WEIGHT_OPTIONS.map(([v, l]) => ({ value: v, label: l }))}
                                  />
                                )}
                              />
                            </div>
                          </div>
                          {(form.formState.errors.weightValue || form.formState.errors.weightUnit) && (
                            <p className="erm"><Info /> {String(form.formState.errors.weightValue?.message || form.formState.errors.weightUnit?.message || "")}</p>
                          )}
                        </div>

                        <FormField
                          control={form.control}
                          name="mrp"
                          render={({ field }) => (
                            <FormItem className={cn("ff", fieldErr("mrp") && "er")}>
                              <FormLabel className="fl">MRP (unit price) <i className="rq">*</i></FormLabel>
                              <div className="in pre">
                                <span className="af">₹</span><FormControl><input type="number" inputMode="decimal" placeholder="0.00" {...field} /></FormControl>
                              </div>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        {sapField(true)}
                      </div>
                    </div>
                  </section>

                  {/* 2 — Regulatory information */}
                  <section className="card fs" id="pf-reg">
                    <SectionHead n={2} title="Regulatory information" sub="Registration, marketing entity and safety information" />
                    <div className="fs-b">
                      <div className="grid2">
                        <FormField
                          control={form.control}
                          name="registrationNo"
                          render={({ field }) => (
                            <FormItem className="ff">
                              <FormLabel className="fl">Registration no.</FormLabel>
                              <div className="in">
                                <FormControl><input placeholder="ISO/REG/9920/1" {...field} value={field.value ?? ""} /></FormControl>
                              </div>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="marketedBy"
                          render={({ field }) => (
                            <FormItem className={cn("ff", fieldErr("marketedBy") && "er")}>
                              <FormLabel className="fl">Marketed by <i className="rq">*</i></FormLabel>
                              {/* v3: native <select> replaced by the shared ComboBox. Same values (marketed-by name), and the
                                  current value is still listed when it is not in the list. Duplicate names collapse to one option. */}
                              <ComboBox
                                ariaLabel="Marketed by"
                                placeholder="Select marketed by"
                                searchPlaceholder="Search marketed by..."
                                countNoun="entities"
                                countNounOne="entity"
                                value={field.value || ""}
                                onChange={(v) => { field.onChange(v); field.onBlur(); }}
                                options={Array.from(new Set([
                                  ...marketedByList.map((m: any) => String(m.name)),
                                  ...(field.value ? [String(field.value)] : []),
                                ])).map((n) => ({ value: n, label: n }))}
                              />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <div className="ff full">
                          <label className="fl" htmlFor="pf-antidote">Antidote statement</label>
                          <div className="in ta">
                            <textarea id="pf-antidote" rows={3} placeholder="Specify emergency procedures and antidote requirements for hazardous handling..." value={antidote} onChange={(e) => setAntidote(e.target.value)} />
                          </div>
                        </div>
                        {cautionTiles}
                      </div>
                    </div>
                  </section>

                  {/* 3 — Tax & packaging */}
                  <section className="card fs" id="pf-pack">
                    <SectionHead n={3} title="Tax & packaging" sub={hidePackagingHierarchy ? "HSN classification" : "HSN classification and packing ratio"} />
                    <div className="fs-b">
                      <div className="grid2">
                        <FormField
                          control={form.control}
                          name="hsnCode"
                          render={({ field }) => (
                            <FormItem className="ff">
                              <FormLabel className="fl">HSN code (tax classification)</FormLabel>
                              <div className="in">
                                <FormControl><input className="mono" placeholder="e.g. 38089190" {...field} value={field.value ?? ""} /></FormControl>
                              </div>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      {!hidePackagingHierarchy && (
                        <>
                          <div className="sub">
                            <h4>Packing ratio</h4>
                            <p className="subp">How QR codes group into shippers, and shippers into pallets.</p>
                            {packingRatio}
                          </div>
                          {qrCalculator}
                        </>
                      )}
                    </div>
                  </section>

                  {/* 4 — Digital assets */}
                  <section className="card fs" id="pf-assets">
                    <SectionHead n={4} title="Digital assets" sub="Logo and documents used on labels" />
                    <div className="fs-b">
                      {logoUpload}
                      <div className="grid2 mt">
                        {labelRow}
                        {/* Final QC (14/12/2026): hidden. The Leaflet PDF upload said "uploaded successfully" but was never saved
                            to the product (no field for it), so it was gone after saving. Comes back when the backend stores it.
                        {leafletRow} */}
                      </div>
                    </div>
                  </section>
                </>
              ) : (
                <>
                  {/* EDIT — editable sections first (owner decision: only these can change after creation) */}
                  <div className="edh"><PencilLine /><b>You can change these</b></div>

                  <section className="card fs" id="pf-ident">
                    <SectionHead title="SAP description" saveAs="Product Identification" />
                    <div className="fs-b">{sapField(false)}</div>
                  </section>

                  <section className="card fs" id="pf-reg">
                    <SectionHead title="Caution logo" sub="Printed on the product label" saveAs="Regulatory Information" />
                    <div className="fs-b">{cautionTiles}</div>
                  </section>

                  {!hidePackagingHierarchy && (
                    <section className="card fs" id="pf-pack">
                      <SectionHead title="Packing ratio" sub="How QR codes group into shippers, and shippers into pallets" saveAs="Packaging Hierarchy" />
                      <div className="fs-b">
                        {packingRatio}
                        {qrCalculator}
                      </div>
                    </section>
                  )}

                  <section className="card fs" id="pf-assets">
                    <SectionHead title="Digital assets" sub="Logo and label file" saveAs="Digital Assets" />
                    <div className="fs-b">
                      {logoUpload}
                      <div className="mt">{labelRow}</div>
                    </div>
                  </section>

                  {/* EDIT — locked details (read-only) */}
                  <section className="card fs lockc">
                    <div className="fs-h">
                      <span className="fs-ic lk"><Lock /></span>
                      <div className="fs-t">
                        <h3>Locked details</h3>
                        <p>Set when the product was created. These can't be changed, so printed codes and labels stay correct.</p>
                      </div>
                    </div>
                    <div className="fs-b">
                      <div className="dlg">
                        <h5>Identification</h5>
                        <dl>
                          {dd("Company", isMaster ? selectedCompany?.name : myCompany?.name || (currentUser as any)?.companyName)}
                          {dd("Company GST", companyGstValue, { mono: true })}
                          {dd("Serialization mode", form.watch("isGs1Compliant") ? "Official GS1 compliant" : "Standardized compliance")}
                          {dd("Product name", form.watch("name"))}
                          {dd("SKU ID", form.watch("skuId"), { mono: true })}
                          {dd("Packaging type", optLabel(UNIT_OPTIONS, form.watch("unit")))}
                          {dd("Weight / volume", form.watch("weightValue") ? `${form.watch("weightValue")} ${form.watch("weightUnit") || ""}` : "")}
                          {/* v3 QC: Indian number format (1,00,000.00). Was: `₹ ${Number(form.watch("mrp")).toFixed(2)}`. Final QC: no space after ₹, as in the list. */}
                          {dd("MRP (unit price)", form.watch("mrp") ? `₹${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(form.watch("mrp")))}` : "")}
                        </dl>
                      </div>
                      <div className="dlg">
                        <h5>Regulatory</h5>
                        <dl>
                          {dd("Registration no.", form.watch("registrationNo"), { mono: true })}
                          {dd("Marketed by", form.watch("marketedBy"))}
                          {dd("Antidote statement", antidote, { full: true })}
                        </dl>
                      </div>
                      <div className="dlg">
                        <h5>Tax &amp; documents</h5>
                        <dl>
                          {dd("HSN code", form.watch("hsnCode"), { mono: true })}
                          {/* Final QC: hidden with the Leaflet PDF upload (never saved, always "Not set").
                          {dd("Leaflet PDF", leafletPdf?.name)} */}
                        </dl>
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>

            {/* Right rail */}
            <aside className="rail" aria-label="Form summary">
              {isEdit ? (
                <div className="card rc">
                  <div className="rc-h"><span>Editable fields</span></div>
                  <div className="edl">
                    {["SAP description", "Caution logo", ...(!hidePackagingHierarchy ? ["Packing ratio"] : []), "Product logo", "Label PDF"].map((t) => (
                      <span key={t} className="edc"><Check />{t}</span>
                    ))}
                  </div>
                  <p className="rfoot">Everything else is locked after creation.</p>
                </div>
              ) : (
                <nav className="card steps" aria-label="Form sections">
                  {SECTIONS.map(([key, title], i) => (
                    <a key={key} href={`#pf-${key}`} className={cn("st", sectionDone[key] && "done", activeSec === key && "on")} aria-current={activeSec === key ? "step" : undefined} onClick={(e) => { e.preventDefault(); goTo(key); }}>
                      <span className="sn">{sectionDone[key] ? <Check /> : i + 1}</span>
                      {title}
                    </a>
                  ))}
                </nav>
              )}
              {!hidePackagingHierarchy && qrCard}
            </aside>
          </div>
        </section>
      </form>
    </Form>
  );
}
