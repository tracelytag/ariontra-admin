import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { 
  useGenerateCodes, 
  useListBatches, 
  useListProducts,
  getListCodesQueryKey,
  getGetProductReportQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { Loader2, ChevronRight, QrCode, Rocket, TriangleAlert } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { ComboBox } from "@/components/ari/pickers";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { usePackagingLevelVisibility } from "@/hooks/use-packaging-level-visibility";

const generateSchema = z.object({
  productId: z.coerce.number({ invalid_type_error: "Product is required" }).min(1, "Product is required"), // Final QC: no raw "Expected number, received nan"
  batchId: z.coerce.number({ invalid_type_error: "Batch is required" }).min(1, "Batch is required"),
  level: z.enum(["unit", "l1", "l2", "shipper", "pallet"]),
  // Owner decision (2026-11-23): up to 1,00,000 codes per request (was 50,000 here; the API itself still allows only 5,000 — see UI-REDESIGN.md §4).
  quantity: z.coerce.number().min(1, "Quantity must be at least 1").max(100000, "Maximum 1,00,000 codes per request"),
});

type GenerateForm = z.infer<typeof generateSchema>;

export default function GenerateCodes() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { hidePackagingLevel } = usePackagingLevelVisibility();
  
  const { data: products = [] } = useListProducts();
  const { data: batches = [] } = useListBatches({});
  const generateCodes = useGenerateCodes();

  const form = useForm<GenerateForm>({
    resolver: zodResolver(generateSchema),
    defaultValues: {
      productId: undefined,
      batchId: undefined,
      level: "unit",
      quantity: 100,
    },
  });

  const selectedProductId = form.watch("productId");

  // Keep SKU ID and Product selection in sync
  // When Product Name or SKU ID changes, update productId and filter/auto-select batch
  const handleProductChange = (val: number) => {
    form.setValue("productId", val, { shouldValidate: true });
    // Check available batches for this product
    const productBatches = batches.filter(b => b.productId === val);
    if (productBatches.length === 1) {
      // If exactly 1 batch exists, automatically select it
      form.setValue("batchId", productBatches[0].id, { shouldValidate: true });
    } else if (productBatches.length > 1) {
      // Check if current batch belongs to new product
      const currentBatchId = form.getValues("batchId");
      const stillValid = productBatches.some(b => b.id === currentBatchId);
      if (!stillValid) {
        form.setValue("batchId", undefined as any, { shouldValidate: true });
      }
    } else {
      form.setValue("batchId", undefined as any, { shouldValidate: true });
    }
  };

  // When Batch is selected directly, automatically select its parent Product Name and SKU ID
  const handleBatchChange = (batchIdVal: number) => {
    form.setValue("batchId", batchIdVal, { shouldValidate: true });
    const targetBatch = batches.find(b => b.id === batchIdVal);
    if (targetBatch && targetBatch.productId) {
      form.setValue("productId", targetBatch.productId, { shouldValidate: true });
    }
  };

  const onSubmit = (values: GenerateForm) => {
    // Guard against a second submit (e.g. Enter key) while the first request is still running
    if (generateCodes.isPending) return;
    const { productId, ...payload } = values;
    generateCodes.mutate({ data: payload as any }, {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getListCodesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductReportQueryKey() });
        toast.success(`Generated ${res.generated} codes successfully`);
        setLocation("/production/codes");
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to generate codes");
      }
    });
  };

  // ---------- v2 presentation (same fields, sync rules, validation and request) ----------
  const nfmt = new Intl.NumberFormat("en-IN");
  const watchBatchId = form.watch("batchId");
  const watchQty = Number(form.watch("quantity")) || 0;
  const errs = form.formState.errors;
  const busy = generateCodes.isPending;
  const todayIso = format(new Date(), "yyyy-MM-dd");
  const isExpired = (b: any) => Boolean(b?.expiryDate && String(b.expiryDate).slice(0, 10) < todayIso);
  const fmtDate = (d?: string | null) => (d ? format(new Date(d), "d MMM yyyy") : "—");
  const selProduct: any = (products as any[]).find((p) => p.id === Number(selectedProductId));
  const selBatch: any = (batches as any[]).find((b) => b.id === Number(watchBatchId));
  const productBatches = (batches as any[]).filter((b) => !selectedProductId || b.productId === Number(selectedProductId));
  // One searchable field for Product Name + SKU ID (both set the same productId, as before)
  const productOptions = (products as any[]).map((p) => ({ value: String(p.id), label: p.name, sub: `${p.skuId}${p.skuSize ? ` · ${p.skuSize}` : ""}` }));
  const batchOptions = productBatches.map((b) => {
    const prod = (products as any[]).find((p) => p.id === b.productId);
    return {
      value: String(b.id),
      label: b.batchNumber,
      sub: `${!selectedProductId && prod ? `${prod.name} · ` : ""}Exp ${fmtDate(b.expiryDate)}`,
      tag: isExpired(b) ? "Expired" : undefined,
      tagTone: "bad" as const,
    };
  });
  const level = form.watch("level");
  const shippers = selProduct && level === "unit" && watchQty > 0 && selProduct.l1Size > 0 ? Math.ceil(watchQty / selProduct.l1Size) : 0;
  const pallets = shippers && selProduct.shipperSize > 0 ? Math.ceil(shippers / selProduct.shipperSize) : 0;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="ari-pg f3 sheet-sc" noValidate>
        <span className="glow a" aria-hidden="true"></span>
        <span className="glow b" aria-hidden="true"></span>

        <header className="ph sticky">
          <nav className="bc" aria-label="Breadcrumb">
            <a href="#" onClick={(e) => { e.preventDefault(); if (!busy) setLocation("/production/codes"); }}>Production</a>
            <ChevronRight />
            <a href="/production/codes" onClick={(e) => { e.preventDefault(); if (!busy) setLocation("/production/codes"); }}>Generate codes</a>
            <ChevronRight />
            <span>New request</span>
          </nav>
          <div className="ph-r">
            <div>
              {/* v3 (owner, 2026-12-07). Was: "Generate Product Codes" / "Initialize secure, GS1-compliant serialization batches." */}
              <h1>Generate codes</h1>
              <p>Create QR codes for one batch of a product.</p>
            </div>
            <div className="ph-a">
              <span className="rqn"><i className="rq">*</i> Required</span>
              <button type="button" className="btn2" disabled={busy} onClick={() => setLocation("/production/codes")}>Cancel</button>
              <button type="submit" className={cn("btn", busy && "busy")} disabled={busy} aria-busy={busy || undefined}>
                {busy ? <><span className="spin lt" /> Generating…</> : <><Rocket /> Generate codes</>}
              </button>
            </div>
          </div>
        </header>

        <section className="body">
          <div className="flay">
            <div className="fcol">
              {busy && (
                <div className="gbusy" role="status">
                  <span className="spin dk" />
                  <div>
                    <b>Generating {nfmt.format(watchQty)} QR codes{selBatch ? ` for ${selBatch.batchNumber}` : ""}…</b>
                    <span>This can take a few seconds. Please don't click again or leave this page — you'll be taken to the codes list when it's done.</span>
                    <i className="gbar"><i /></i>
                  </div>
                </div>
              )}

              <section className={cn("card fs", busy && "locked")} aria-disabled={busy || undefined}>
                <div className="fs-h">
                  <span className="fs-ic"><QrCode /></span>
                  <div className="fs-t">
                    <h3>Serialization request details</h3>
                    <p>Product, batch and quantity</p>
                  </div>
                </div>
                <div className="fs-b">
                  <div className="grid2">
                    <FormField
                      control={form.control}
                      name="productId"
                      render={({ field }) => (
                        <FormItem className={cn("ff full", errs.productId && "er")}>
                          <FormLabel className="fl">Product <i className="rq">*</i></FormLabel>
                          <ComboBox
                            ariaLabel="Product"
                            options={productOptions}
                            value={field.value ? String(field.value) : ""}
                            onChange={(v) => handleProductChange(Number(v))}
                            placeholder="Select product (name or SKU)"
                            searchPlaceholder="Search by name or SKU..."
                            countNoun="products"
                            countNounOne="product"
                            emptyText="No products found"
                            invalid={Boolean(errs.productId)}
                          />
                          {errs.productId ? <FormMessage /> : <p className="hlp">One field for product name and SKU — search by either.</p>}
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="batchId"
                      render={({ field }) => (
                        <FormItem className={cn("ff full", errs.batchId && "er")}>
                          <FormLabel className="fl">Batch no. <i className="rq">*</i></FormLabel>
                          <ComboBox
                            ariaLabel="Batch"
                            options={batchOptions}
                            value={field.value ? String(field.value) : ""}
                            onChange={(v) => handleBatchChange(Number(v))}
                            placeholder={selectedProductId && !productBatches.length ? "No batches for this product" : "Select active batch"}
                            searchPlaceholder="Search batch no..."
                            countNoun="batches"
                            countNounOne="batch"
                            emptyText="No batches found"
                            invalid={Boolean(errs.batchId)}
                          />
                          {errs.batchId ? (
                            <FormMessage />
                          ) : (
                            <p className="hlp">
                              {selectedProductId
                                ? `${productBatches.length} batch${productBatches.length === 1 ? "" : "es"} for this product.`
                                : "Choosing a batch also selects its product."}
                            </p>
                          )}
                        </FormItem>
                      )}
                    />

                    {selBatch && isExpired(selBatch) && (
                      <div className="note warn full" role="alert">
                        <TriangleAlert />
                        <div><b>This batch expired on {fmtDate(selBatch.expiryDate)}.</b> Check before generating codes for it.</div>
                      </div>
                    )}

                    <FormField
                      control={form.control}
                      name="quantity"
                      render={({ field }) => (
                        <FormItem className={cn("ff", errs.quantity && "er")}>
                          <FormLabel className="fl">Quantity of codes <i className="rq">*</i></FormLabel>
                          <div className="in suf">
                            <FormControl>
                              <input type="number" inputMode="numeric" min={1} max={100000} placeholder="Enter quantity (e.g., 5000)" {...field} />
                            </FormControl>
                            <span className="af">codes</span>
                          </div>
                          {errs.quantity ? <FormMessage /> : <p className="hlp">Maximum 1,00,000 codes per request.</p>}
                        </FormItem>
                      )}
                    />

                    {/* Packaging Level — hidden in redesign (owner decision, 2026-11-23). Requests keep the default level "unit".
                        Previously shown unless usePackagingLevelVisibility() hid it. Options were: Unit, Level 1 (L1), Level 2 (L2), Shipper, Pallet.
                    {!hidePackagingLevel && ( <FormField name="level" … /> )} */}
                  </div>
                </div>
              </section>
            </div>

            <aside className="rail" aria-label="Request summary">
              <div className="card rc">
                <div className="rc-h"><span>Request summary</span></div>
                <div className={cn("rbig", !(watchQty > 0 && watchQty <= 100000) && "dim")}>{watchQty > 0 ? nfmt.format(watchQty) : "—"}</div>
                <p className="rsub">QR codes to generate</p>
                <div className="rr"><span>Product</span><b>{selProduct?.name || "—"}</b></div>
                <div className="rr"><span>SKU</span><b className="mono">{selProduct?.skuId || "—"}</b></div>
                <div className="rr"><span>Batch</span><b className="mono">{selBatch?.batchNumber || "—"}</b></div>
                <div className="rr"><span>Mfg / Expiry</span><b>{selBatch ? `${fmtDate(selBatch.mfgDate)} → ${fmtDate(selBatch.expiryDate)}` : "—"}</b></div>
                {selBatch && (
                  <div className="rr">
                    <span>Batch status</span>
                    <b>{isExpired(selBatch) ? <span className="pill bad sm">Expired</span> : <span className="pill ok sm">Activated</span>}</b>
                  </div>
                )}
                {shippers > 0 && (
                  <p className="rwhy">
                    ≈ {nfmt.format(shippers)} shippers{pallets ? ` · ${nfmt.format(pallets)} pallet${pallets > 1 ? "s" : ""}` : ""} with this product's packing ratio ({selProduct.l1Size} QR / shipper{selProduct.shipperSize ? `, ${selProduct.shipperSize} shippers / pallet` : ""}).
                  </p>
                )}
                <p className="rfoot">Nothing is generated until you press Generate codes.</p>
              </div>

              {/* "GS1 Standards" card and the "Frankfurt Facility" stock photo — hidden in redesign (owner approved, 2026-11-23).
                  The card text ("AIDC-256 algorithm", "all serials include a 14-digit GTIN") did not match how codes are generated,
                  and the photo was an external image link. */}
            </aside>
          </div>
        </section>
      </form>
    </Form>
  );
}
