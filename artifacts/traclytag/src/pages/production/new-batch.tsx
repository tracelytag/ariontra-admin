import { useState, useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { useLeaveConfirm } from "@/components/ari/LeaveConfirm";
import {
  useCreateBatch,
  getListBatchesQueryKey,
  useListProducts,
  useListLocations,
  useListBatches,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { format } from "date-fns";
import { Package, CalendarIcon, Loader2, CheckCircle2, ChevronRight, Layers, Save, Info } from "lucide-react";
import { ComboBox, DateField, SelectMenu } from "@/components/ari/pickers";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { HierarchicalDatePicker } from "@/components/ui/hierarchical-date-picker";
import { cn } from "@/lib/utils";

const batchSchema = z.object({
  productId: z.coerce.number({ invalid_type_error: "Product is required" }).min(1, "Product is required"), // Final QC: no raw "Expected number, received nan"
  batchNumber: z.string().min(1, "Batch number is required"),
  mfgDate: z.date({ required_error: "Manufacturing date is required" }),
  expiryDate: z.date({ required_error: "Expiry date is required" }),
});

type BatchForm = z.infer<typeof batchSchema>;

import { useConfirmAlerts, requestMultipleConfirmations } from "@/hooks/useConfirmAlerts";

export default function NewBatch() {
  const { id: idStr } = useParams<{ id?: string }>();
  const id = idStr ? parseInt(idStr, 10) : undefined;
  const isEdit = id !== undefined;

  const { confirmCount } = useConfirmAlerts();
  const { data: products = [] } = useListProducts();
  const { data: locations = [] } = useListLocations();
  const { data: batches = [] } = useListBatches();
  const batch = batches.find(b => b.id === id);
  const factories = locations;
  const createBatch = useCreateBatch();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  // Local/UI Mock States
  const [factoryLocation, setFactoryLocation] = useState("");
  const [mfgOpen, setMfgOpen] = useState(false);
  const [expiryOpen, setExpiryOpen] = useState(false);

  const [dirtySections, setDirtySections] = useState<Record<string, boolean>>({});

  const markSectionDirty = (sectionName: string) => {
    setDirtySections((prev) => ({ ...prev, [sectionName]: true }));
  };

  const markSectionClean = (sectionName: string) => {
    setDirtySections((prev) => ({ ...prev, [sectionName]: false }));
  };

  const hasAnyDirtySection = Object.values(dirtySections).some(Boolean);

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

  const form = useForm<BatchForm>({
    resolver: zodResolver(batchSchema),
    defaultValues: {
      productId: undefined,
      batchNumber: "",
      mfgDate: undefined as any,
      expiryDate: undefined as any,
    },
  });

  useEffect(() => {
    if (isEdit && batch) {
      form.reset({
        productId: batch.productId,
        batchNumber: batch.batchNumber ?? "",
        mfgDate: batch.mfgDate ? new Date(batch.mfgDate) : undefined as any,
        expiryDate: batch.expiryDate ? new Date(batch.expiryDate) : undefined as any,
      });
      setDirtySections({});
    }
  }, [batch, isEdit, form]);

  const watchBatchNumber = form.watch("batchNumber") || "";

  const getPayload = () => {
    const values = form.getValues();
    return {
      productId: values.productId,
      batchNumber: values.batchNumber,
      mfgDate: values.mfgDate ? format(values.mfgDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"),
      expiryDate: values.expiryDate ? format(values.expiryDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"),
    };
  };

  const handleSaveSection = async (sectionName: string) => {
    if (!isEdit || !id) return;
    const confirmed = await requestMultipleConfirmations(confirmCount, sectionName);
    if (!confirmed) return;

    const payload = getPayload();

    try {
      const res = await fetch(`/api/batches/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to update ${sectionName}`);
      }
      queryClient.invalidateQueries({
        queryKey: getListBatchesQueryKey(),
      });
      markSectionClean(sectionName);
      toast.success(`${sectionName} saved successfully`);
    } catch (error: any) {
      toast.error(error.message || `Failed to update ${sectionName}`);
    }
  };

  const onSubmit = (values: BatchForm) => {
    const payload = getPayload();

    if (isEdit) {
      fetch(`/api/batches/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(async (res) => {
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || "Failed to update batch");
          }
          queryClient.invalidateQueries({
            queryKey: getListBatchesQueryKey(),
          });
          setDirtySections({});
          toast.success("Batch updated successfully");
          setLocation("/production/batches");
        })
        .catch((error) => {
          toast.error(error.message || "Failed to update batch");
        });
    } else {
      createBatch.mutate(
        { data: payload as any },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({
              queryKey: getListBatchesQueryKey(),
            });
            toast.success("Batch created successfully");
            setLocation("/production/batches");
          },
          onError: (error: any) => {
            toast.error(error?.data?.error || "Failed to create batch");
          },
        }
      );
    }
  };

  // ---------- v2 presentation (no change to data, validation or API) ----------
  const watchProductId = form.watch("productId");
  const watchMfg = form.watch("mfgDate");
  const watchExpiry = form.watch("expiryDate");
  const selectedProduct: any = (products as any[]).find((p) => p.id === Number(watchProductId));
  const errs = form.formState.errors;
  const fmtDate = (d?: Date | null) => (d ? format(d, "d MMM yyyy") : "—");
  const productOptions = (products as any[]).map((p) => ({ value: String(p.id), label: p.name, sub: p.skuId }));
  const locationOptions = (factories as any[]).map((loc) => ({ value: loc.locationName, label: loc.locationName, tag: loc.locationType }));
  const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <Form {...form}>
      {leave.dialog}
      <form onSubmit={form.handleSubmit(onSubmit)} className="ari-pg f3 sheet-sc" noValidate>
        <span className="glow a" aria-hidden="true"></span>
        <span className="glow b" aria-hidden="true"></span>

        <header className="ph sticky">
          <nav className="bc" aria-label="Breadcrumb">
            <a href="#" onClick={(e) => { e.preventDefault(); confirmNavigation("/production/batches"); }}>Production</a>
            <ChevronRight />
            <a href="/production/batches" onClick={(e) => { e.preventDefault(); confirmNavigation("/production/batches"); }}>Batches</a>
            <ChevronRight />
            <span>{isEdit ? "Edit batch" : "Add batch"}</span>
          </nav>
          <div className="ph-r">
            <div>
              {/* v3 (owner, 2026-12-07). Was: "Edit Batch Lot" / "Add New Batch";
                  "Update details for this production lot using section save buttons." / "Initialize a new production lot for GS1 serialization tracking." */}
              <h1>{isEdit ? "Edit batch" : "Add batch"}</h1>
              <p>{isEdit ? "Update this production lot. Each section saves on its own." : "A production lot of one product, with its manufacturing and expiry dates."}</p>
            </div>
            <div className="ph-a">
              {!isEdit && <span className="rqn"><i className="rq">*</i> Required</span>}
              <button type="button" className="btn2" onClick={() => confirmNavigation("/production/batches")}>
                {/* Final QC: was "Discard"; "Cancel" as on the other Add pages. */}
                {isEdit ? "Back to batches" : "Cancel"}
              </button>
              {!isEdit && (
                <button type="submit" className="btn" disabled={createBatch.isPending}>
                  {createBatch.isPending ? <span className="spin lt" /> : <Save />} Save batch
                </button>
              )}
            </div>
          </div>
        </header>

        <section className="body">
          <div className="flay">
            <div className="fcol">
              <section className="card fs">
                <div className="fs-h">
                  <span className="fs-ic"><Layers /></span>
                  <div className="fs-t">
                    <h3>Batch identification &amp; manufacturing</h3>
                    <p>Product, batch number and production dates</p>
                  </div>
                  {/* Edit mode is unreachable (no route; the API rejects batch edits). Kept as it was. */}
                  {isEdit && dirtySections["Batch Identification"] && <span className="dirty">Unsaved changes</span>}
                  {isEdit && (
                    <button type="button" className="btn-gh" onClick={() => handleSaveSection("Batch Identification")}>
                      <Save /> Save section
                    </button>
                  )}
                </div>
                <div className="fs-b">
                  <div className="grid2">
                    <FormField
                      control={form.control}
                      name="productId"
                      render={({ field }) => (
                        <FormItem className={cn("ff full", errs.productId && "er")}>
                          <FormLabel className="fl">Select product <i className="rq">*</i></FormLabel>
                          <ComboBox
                            ariaLabel="Select product"
                            options={productOptions}
                            value={field.value ? String(field.value) : ""}
                            onChange={(v) => field.onChange(Number(v))}
                            placeholder="Choose a registered product..."
                            searchPlaceholder="Search by name or SKU..."
                            countNoun="products"
                            countNounOne="product"
                            emptyText="No products found"
                            invalid={Boolean(errs.productId)}
                          />
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="batchNumber"
                      render={({ field }) => (
                        <FormItem className={cn("ff full", errs.batchNumber && "er")}>
                          <FormLabel className="fl">Unique batch name / no. <i className="rq">*</i></FormLabel>
                          <div className={cn("in", watchBatchNumber.length > 5 && "good")}>
                            <FormControl>
                              <input className="mono" placeholder="e.g., BN-2023-OCT-004" {...field} />
                            </FormControl>
                            {watchBatchNumber.length > 5 && <span className="okc"><CheckCircle2 /></span>}
                          </div>
                          {errs.batchNumber ? <FormMessage /> : <p className="hlp">Recommended format: <code>[REGION]-[YEAR]-[TYPE]-[SEQ]</code></p>}
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="mfgDate"
                      render={({ field }) => (
                        <FormItem className={cn("ff", errs.mfgDate && "er")}>
                          <FormLabel className="fl">Manufacturing date <i className="rq">*</i></FormLabel>
                          <DateField
                            ariaLabel="Manufacturing date"
                            value={field.value || null}
                            onChange={(d) => field.onChange(d ?? undefined)}
                            onBlur={field.onBlur}
                            isDisabled={(date) => date > new Date()}
                            disabledMessage="Manufacturing date can't be in the future"
                            invalid={Boolean(errs.mfgDate)}
                            hint={errs.mfgDate ? undefined : "Type DD/MM/YYYY or pick from the calendar. Can't be a future date."}
                          />
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="expiryDate"
                      render={({ field }) => (
                        <FormItem className={cn("ff", errs.expiryDate && "er")}>
                          <FormLabel className="fl">Expiry date <i className="rq">*</i></FormLabel>
                          <DateField
                            ariaLabel="Expiry date"
                            value={field.value || null}
                            onChange={(d) => field.onChange(d ?? undefined)}
                            onBlur={field.onBlur}
                            isDisabled={(date) => {
                              const mfg = form.getValues("mfgDate");
                              if (mfg) return date < mfg;
                              return false;
                            }}
                            disabledMessage="Expiry date must be on or after the manufacturing date"
                            invalid={Boolean(errs.expiryDate)}
                            hint={errs.expiryDate ? undefined : "Type DD/MM/YYYY or pick. Must be on or after the manufacturing date."}
                          />
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="ff full">
                      <label className="fl">Facility location</label>
                      <SelectMenu
                        ariaLabel="Facility location"
                        options={locationOptions}
                        value={factoryLocation}
                        onChange={setFactoryLocation}
                        placeholder="Select facility location..."
                        emptyText="No locations registered. Please add one on the Locations page."
                      />
                    </div>
                  </div>

                  <div className="note mt">
                    <Info />
                    <div>
                      {/* v3: plain wording of the same rule (batches are never edited or deleted). Was:
                          "Compliance note. Once saved, batch serialization parameters are locked for GS1 auditing. Ensure all manufacturing
                          dates align with localized facility logs to prevent synchronization errors during Level 2 aggregation." */}
                      <b>Check before you save.</b> A batch can't be edited or deleted after it is saved, so make sure the product and dates are right.
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <aside className="rail" aria-label="Batch summary">
              <div className="card rc">
                <div className="rc-h"><span>Selected product</span></div>
                {selectedProduct ? (
                  <>
                    <div className="sp-n"><b>{selectedProduct.name}</b><span className="sku">{selectedProduct.skuId}</span></div>
                    <div className="rr"><span>GTIN</span><b className="mono">{selectedProduct.gtin || "—"}</b></div>
                    <div className="rr"><span>MRP</span><b>{selectedProduct.mrp != null ? `₹${inr.format(Number(selectedProduct.mrp))}` : "—"}</b></div>
                    <div className="rr"><span>Marketed by</span><b>{selectedProduct.marketedBy || "—"}</b></div>
                    <div className="rr"><span>Packing ratio</span><b>{selectedProduct.l1Size ?? 0} QR / shipper</b></div>
                  </>
                ) : (
                  <p className="rsub" style={{ marginTop: 8 }}>Choose a product to see its details here.</p>
                )}
              </div>
              <div className="card rc">
                <div className="rc-h"><span>Batch preview</span></div>
                <div className="bprev">
                  <span className="bno">{watchBatchNumber || "—"}</span>
                  <div className="rr"><span>Mfg</span><b>{fmtDate(watchMfg)}</b></div>
                  <div className="rr"><span>Expiry</span><b>{fmtDate(watchExpiry)}</b></div>
                  <div className="rr"><span>Facility</span><b>{factoryLocation || "—"}</b></div>
                </div>
              </div>

              {/* "GS1 Aggregation" info card — hidden in redesign (owner approved, 2026-11-23). Original text:
                  "This batch will generate unique barcodes matching GS1 compliance layouts. Standard formatting binds
                  packaging hierarchies (L1, L2, Shipper, Pallet) cryptographically inside node 04 registers." */}
            </aside>
          </div>
        </section>
      </form>
    </Form>
  );
}
