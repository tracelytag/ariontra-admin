import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { 
  useGenerateCodes, 
  useListBatches, 
  useListProducts,
  useGetProductReport, 
  getGetProductReportQueryKey,
  getListCodesQueryKey,
  useGetCurrentUser
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { 
  Search, 
  Loader2, 
  ChevronRight, 
  Download, 
  Plus, 
  ChevronLeft, 
  RotateCcw,
  Barcode,
  Eye,
  Copy,
  Grid,
  List,
  Link as LinkIcon,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  QrCode,
  X,
  Layers,
  Package
} from "lucide-react";
import { format } from "date-fns";
import { ComboBox } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { useDatamatrixUrlMode } from "@/hooks/use-datamatrix-url-mode";
import { usePackagingLevelVisibility } from "@/hooks/use-packaging-level-visibility";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import bwipjs from "bwip-js";

function fixGtinCheckDigit(gtin: string): string {
  if (!gtin) return "";
  let digitsOnly = gtin.replace(/\D/g, "");
  if (digitsOnly.length < 14) {
    digitsOnly = digitsOnly.padStart(14, "0");
  } else if (digitsOnly.length > 14) {
    digitsOnly = digitsOnly.slice(0, 14);
  }
  
  const digits = digitsOnly.slice(0, 13).split("").map(Number);
  let sum = 0;
  for (let i = 0; i < 13; i++) {
    const weight = i % 2 === 0 ? 3 : 1;
    sum += digits[i] * weight;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return digitsOnly.slice(0, 13) + checkDigit;
}

function fixSsccCheckDigit(sscc: string): string {
  if (!sscc) return "";
  let digitsOnly = sscc.replace(/\D/g, "");
  if (digitsOnly.length < 18) {
    digitsOnly = digitsOnly.padStart(18, "0");
  } else if (digitsOnly.length > 18) {
    digitsOnly = digitsOnly.slice(0, 18);
  }
  
  const digits = digitsOnly.slice(0, 17).split("").map(Number);
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const weight = i % 2 === 0 ? 3 : 1;
    sum += digits[i] * weight;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return digitsOnly.slice(0, 17) + checkDigit;
}

function toYYMMDD(d?: string | Date | null): string {
  if (!d) return "";
  if (typeof d === "string") {
    const s = d.trim();
    if (/^\d{6}$/.test(s)) return s;
    const m1 = s.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
    if (m1) {
      const dd = m1[1]!.padStart(2, "0");
      const months: Record<string, string> = {
        jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
        jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
      };
      const mm = months[m1[2]!.toLowerCase()] || "01";
      const yy = m1[3]!.slice(-2);
      return `${yy}${mm}${dd}`;
    }
    const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const yy = isoMatch[1]!.slice(-2);
      const mm = isoMatch[2]!;
      const dd = isoMatch[3]!;
      return `${yy}${mm}${dd}`;
    }
  }
  try {
    const dateObj = typeof d === "string" ? new Date(d) : d;
    if (dateObj && !isNaN(dateObj.getTime())) {
      const yy = String(dateObj.getFullYear() % 100).padStart(2, "0");
      const mm = String(dateObj.getMonth() + 1).padStart(2, "0");
      const dd = String(dateObj.getDate()).padStart(2, "0");
      return `${yy}${mm}${dd}`;
    }
  } catch {}
  return "";
}

function DataMatrixBarcode({ 
  rawString, 
  size, 
  urlMode, 
  verificationUrl 
}: { 
  rawString: string; 
  size: number; 
  urlMode?: boolean; 
  verificationUrl?: string; 
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    
    try {
      const parsed = parseGs1Raw(rawString);
      let barcodeType = "datamatrix";
      let barcodeText = rawString;

      if (verificationUrl) {
        barcodeText = verificationUrl;
        barcodeType = "datamatrix";
      } else if (!parsed.fallback && !parsed.error) {
        if (parsed.sscc) {
          const validSscc = fixSsccCheckDigit(parsed.sscc);
          barcodeText = `(00)${validSscc}`;
          barcodeType = "gs1datamatrix";
        } else if (parsed.gtin && /^\d{8,14}$/.test(parsed.gtin)) {
          // Path 1: Valid GTIN Available
          const validGtin = fixGtinCheckDigit(parsed.gtin);
          const mfgPart = parsed.mfg ? `(11)${toYYMMDD(parsed.mfg)}` : "";
          const expPart = parsed.expiry ? `(17)${toYYMMDD(parsed.expiry)}` : "";
          barcodeText = `(01)${validGtin}(21)${parsed.serial || ""}(10)${parsed.batch || ""}${mfgPart}${expPart}`;
          barcodeType = "gs1datamatrix";
        } else {
          // Path 2: Without GTIN (Fix as per TracelyTag QR Architecture):
          // (01) is removed. Encodes (10) Batch, (11) Mfg, (17) Expiry, (21) Serial
          const mfgPart = parsed.mfg ? `(11)${toYYMMDD(parsed.mfg)}` : "";
          const expPart = parsed.expiry ? `(17)${toYYMMDD(parsed.expiry)}` : "";
          barcodeText = `(10)${parsed.batch || ""}${mfgPart}${expPart}(21)${parsed.serial || ""}`;
          barcodeType = "gs1datamatrix";
        }
      }

      bwipjs.toCanvas(canvasRef.current, {
        bcid: barcodeType,
        text: barcodeText || "TRACELYTAG",
        scale: 3,
        height: 10,
        width: 10,
        includetext: false,
      });
    } catch (err) {
      console.error("Failed to render barcode locally via bwip-js:", err);
      const ctx = canvasRef.current.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        ctx.fillStyle = "#ef4444";
        ctx.font = "8px monospace";
        ctx.fillText("Error", 5, 12);
      }
    }
  }, [rawString, urlMode, verificationUrl]);

  return (
    <canvas 
      ref={canvasRef} 
      className="block max-w-full aspect-square"
      style={{ width: `${size}px`, height: "auto" }} 
    />
  );
}

function parseGs1Raw(raw: string) {
  if (!raw) return {};
  if (raw.startsWith("INVALID_") || raw.startsWith("SH-")) {
    return { error: raw };
  }
  if (raw.startsWith("00") || raw.startsWith("(00)")) {
    const cleanSscc = raw.replace(/^\(00\)/, "").replace(/^00/, "");
    return { sscc: cleanSscc };
  }
  
  // Parentheses format e.g. (10)PCM2604A(11)260401(17)280430(21)W6K5H7F6Z or (01)...
  if (raw.includes("(") && raw.includes(")")) {
    let gtin = "";
    let serial = "";
    let batch = "";
    let expiry = "";
    let mfg = "";
    const m01 = raw.match(/\(01\)([^()]+)/);
    // GTIN must be strictly 8-14 digits, never GSTIN
    if (m01 && /^\d{8,14}$/.test(m01[1])) gtin = m01[1];
    const m21 = raw.match(/\(21\)([^()]+)/);
    if (m21) serial = m21[1];
    const m10 = raw.match(/\(10\)([^()]+)/);
    if (m10) batch = m10[1];
    const m17 = raw.match(/\(17\)([^()]+)/);
    if (m17) expiry = m17[1];
    const m11 = raw.match(/\(11\)([^()]+)/);
    if (m11) mfg = m11[1];

    if (gtin || serial || batch || expiry || mfg) {
      return { gtin, serial, batch, expiry, mfg };
    }
  }

  // Replace separators with a pipe for easy splitting
  const clean = raw.replace(/<GS>/g, "|").replace(/\u001d/g, "|").replace(/\u00e8/g, "|");
  
  let gtin = "";
  let serial = "";
  let batch = "";
  let expiry = "";
  let mfg = "";
  
  let pos = 0;
  while (pos < clean.length) {
    const ai = clean.substring(pos, pos + 2);
    pos += 2;
    if (ai === "01") {
      const nextPipe = clean.indexOf("|", pos);
      let gtinVal = "";
      if (nextPipe > -1) {
        gtinVal = clean.substring(pos, nextPipe);
        pos = nextPipe + 1;
      } else {
        const rest = clean.substring(pos);
        const matchNext = rest.match(/(21|10|17|11)/);
        if (matchNext && matchNext.index !== undefined && matchNext.index > 0) {
          gtinVal = rest.substring(0, matchNext.index);
          pos += matchNext.index;
        } else {
          gtinVal = rest.substring(0, 14);
          pos += 14;
        }
      }
      if (/^\d{8,14}$/.test(gtinVal)) {
        gtin = gtinVal;
      }
    } else if (ai === "21") {
      const nextPipe = clean.indexOf("|", pos);
      if (nextPipe > -1) {
        serial = clean.substring(pos, nextPipe);
        pos = nextPipe + 1;
      } else {
        const rest = clean.substring(pos);
        const matchNext = rest.match(/(10|17|11)/);
        if (matchNext && matchNext.index !== undefined && matchNext.index > 0) {
          serial = rest.substring(0, matchNext.index);
          pos += matchNext.index;
        } else {
          serial = rest;
          pos = clean.length;
        }
      }
    } else if (ai === "10") {
      const nextPipe = clean.indexOf("|", pos);
      if (nextPipe > -1) {
        batch = clean.substring(pos, nextPipe);
        pos = nextPipe + 1;
      } else {
        const rest = clean.substring(pos);
        const matchNext = rest.match(/(21|17|11)/);
        if (matchNext && matchNext.index !== undefined && matchNext.index > 0) {
          batch = rest.substring(0, matchNext.index);
          pos += matchNext.index;
        } else {
          batch = rest;
          pos = clean.length;
        }
      }
    } else if (ai === "17") {
      expiry = clean.substring(pos, pos + 6);
      pos += 6;
    } else if (ai === "11") {
      mfg = clean.substring(pos, pos + 6);
      pos += 6;
    } else {
      break;
    }
  }
  
  if (!gtin && !serial && !batch && !expiry && !mfg) {
    return { fallback: raw };
  }
  
  return { gtin, serial, batch, expiry, mfg };
}

function formatCustomDate(inputDate?: string | Date | null, fallbackDate?: string | Date | null): string {
  const d = inputDate || fallbackDate;
  if (!d) return "";

  const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

  // 1. If it's a 6-digit GS1 date string YYMMDD (e.g. "260401" or "280430")
  if (typeof d === "string" && /^\d{6}$/.test(d.trim())) {
    const trimmed = d.trim();
    const yy = trimmed.substring(0, 2);
    const mm = parseInt(trimmed.substring(2, 4), 10);
    const dd = trimmed.substring(4, 6);
    if (mm >= 1 && mm <= 12) {
      const mmm = monthNames[mm - 1];
      return `${dd}-${mmm}-${yy}`;
    }
  }

  // 2. If it's already in DD-MMM-YY format (e.g. "01-APR-26")
  if (typeof d === "string" && /^\d{2}-[A-Za-z]{3}-\d{2}$/.test(d.trim())) {
    return d.trim().toUpperCase();
  }

  // 3. If it's an ISO string YYYY-MM-DD or full date
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d.trim())) {
    const parts = d.trim().split("T")[0].split("-");
    const yyyy = parts[0];
    const mm = parseInt(parts[1], 10);
    const dd = parts[2];
    if (mm >= 1 && mm <= 12) {
      const mmm = monthNames[mm - 1];
      const yy = yyyy.slice(-2);
      return `${dd}-${mmm}-${yy}`;
    }
  }

  // 4. Fallback Date object parsing
  try {
    const dateObj = typeof d === "string" ? new Date(d) : d;
    if (!isNaN(dateObj.getTime())) {
      return format(dateObj, "dd-MMM-yy").toUpperCase();
    }
  } catch {
    // ignore
  }

  return "";
}

const getCustomFormattedCodeLink = (code: any) => {
  const raw = code.rawString || "";
  const parsed = parseGs1Raw(raw);
  
  // GSTIN kept in business profile/separate
  const gstNo = code.companyGstin || "";

  // Batch No
  const batchNo = parsed.batch || code.batchNumber || "PCM2604A";

  // Manufacturing Date (DD-MMM-YY)
  let mfgDate = formatCustomDate(parsed.mfg, code.mfgDate || code.createdAt);
  if (!mfgDate) {
    mfgDate = format(new Date(), "dd-MMM-yy").toUpperCase();
  }

  // Expiry Date (DD-MMM-YY)
  let expDate = formatCustomDate(parsed.expiry, code.expiryDate);
  if (!expDate) {
    const fallbackExp = new Date();
    fallbackExp.setFullYear(fallbackExp.getFullYear() + 2);
    expDate = format(fallbackExp, "dd-MMM-yy").toUpperCase();
  }

  // Serial No
  const serialNo = parsed.serial || code.serialNumber || (raw && !raw.startsWith("00") && !raw.startsWith("(01)") && !raw.startsWith("INVALID_") ? raw : "W6K5H7F6Z");

  const cleanBatch = batchNo.replace(/-/g, "");
  return gstNo 
    ? `${gstNo}-${cleanBatch}-${mfgDate}-${expDate}-${serialNo}`
    : `${cleanBatch}-${mfgDate}-${expDate}-${serialNo}`;
};

const getProductString = (
  raw: string, 
  gtin?: string,
  companyGstin?: string, 
  fallbackBatch?: string, 
  fallbackSerial?: string, 
  fallbackExpiry?: string,
  fallbackMfg?: string
) => {
  const parsed = parseGs1Raw(raw);
  if (parsed.sscc) {
    const validSscc = fixSsccCheckDigit(parsed.sscc);
    return `(00)${validSscc}`;
  }

  const rawGtin = (parsed.gtin && /^\d{8,14}$/.test(parsed.gtin)) ? parsed.gtin : (gtin && /^\d{8,14}$/.test(gtin) ? gtin : "");
  const serialNum = parsed.serial || fallbackSerial || (raw && !raw.startsWith("00") && !raw.startsWith("(01)") && !raw.startsWith("INVALID_") ? raw : "W6K5H7F6Z");
  const batchNum = parsed.batch || fallbackBatch || "PCM2604A";
  
  const mfgYY = toYYMMDD(parsed.mfg || fallbackMfg);
  const expYY = toYYMMDD(parsed.expiry || fallbackExpiry);

  // Path 1: With Valid GTIN
  if (rawGtin) {
    return `(01)${rawGtin}${batchNum ? `(10)${batchNum}` : ""}${mfgYY ? `(11)${mfgYY}` : ""}${expYY ? `(17)${expYY}` : ""}(21)${serialNum}`;
  }

  // Path 2: Without GTIN (Fix as per TracelyTag QR Architecture)
  // (01) is omitted. Encodes (10) Batch, (11) Mfg, (17) Expiry, (21) Serial
  return `${batchNum ? `(10)${batchNum}` : ""}${mfgYY ? `(11)${mfgYY}` : ""}${expYY ? `(17)${expYY}` : ""}(21)${serialNum}`;
};

const renderGs1Text = (codeObj: any, onCopy: () => void) => {
  const raw = codeObj.rawString || "";
  const companyGstin = codeObj.companyGstin;
  const parsed = parseGs1Raw(raw);

  if (parsed.sscc) {
    const validSscc = fixSsccCheckDigit(parsed.sscc);
    return (
      <div className="w-full min-w-0 flex items-start justify-between gap-1.5 font-mono">
        <div className="min-w-0 break-all text-[11px] leading-snug font-bold text-slate-900">(00){validSscc}</div>
        <button type="button" onClick={onCopy} className="text-slate-400 hover:text-blue-600 p-0.5 rounded cursor-pointer transition-colors shrink-0" title="Copy raw DataMatrix code">
          <Copy className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // Check for genuine numeric GTIN (never GSTIN!)
  const rawGtin = (parsed.gtin && /^\d{8,14}$/.test(parsed.gtin)) ? parsed.gtin : (codeObj.gtin && /^\d{8,14}$/.test(codeObj.gtin) ? codeObj.gtin : "");
  const serialNum = parsed.serial || codeObj.serialNumber || (raw && !raw.startsWith("00") && !raw.startsWith("(01)") && !raw.startsWith("INVALID_") ? raw : "W6K5H7F6Z");
  const batchNum = parsed.batch || codeObj.batchNumber || "PCM2604A";

  const mfgYY = toYYMMDD(parsed.mfg || codeObj.mfgDate || codeObj.createdAt);
  const expYY = toYYMMDD(parsed.expiry || codeObj.expiryDate);

  const mfgDisplay = formatCustomDate(parsed.mfg, codeObj.mfgDate || codeObj.createdAt);
  const expDisplay = formatCustomDate(parsed.expiry, codeObj.expiryDate);

  const productString = rawGtin
    ? `(01)${rawGtin}${batchNum ? `(10)${batchNum}` : ""}${mfgYY ? `(11)${mfgYY}` : ""}${expYY ? `(17)${expYY}` : ""}(21)${serialNum}`
    : `${batchNum ? `(10)${batchNum}` : ""}${mfgYY ? `(11)${mfgYY}` : ""}${expYY ? `(17)${expYY}` : ""}(21)${serialNum}`;

  return (
    <div className="text-[11px] font-mono text-slate-900 text-left space-y-0.5 w-full leading-tight">
      {/* If GTIN is available, show (01) line */}
      {rawGtin ? (
        <div className="min-w-0 flex items-start justify-between gap-1.5">
          <span className="min-w-0 break-all leading-snug font-bold text-blue-700">(01){rawGtin}</span>
          <button
            type="button"
            onClick={onCopy}
            className="text-slate-400 hover:text-blue-600 p-0.5 rounded cursor-pointer transition-colors shrink-0"
            title="Copy raw DataMatrix code"
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-1 mb-1">
          {companyGstin ? (
            <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
              GSTIN: {companyGstin}
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 italic">Without GTIN</span>
          )}
          <button
            type="button"
            onClick={onCopy}
            className="text-slate-400 hover:text-blue-600 p-0.5 rounded cursor-pointer transition-colors shrink-0"
            title="Copy raw DataMatrix code"
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* GS1 AIs */}
      {batchNum && (
        <div className="font-bold flex items-center justify-between">
          <span>(10){batchNum}</span>
          <span className="text-[9px] font-normal text-slate-400">Batch/Lot</span>
        </div>
      )}
      {mfgYY && (
        <div className="font-bold flex items-center justify-between">
          <span>(11){mfgYY}</span>
          <span className="text-[9px] font-normal text-slate-400">{mfgDisplay || "Production Date"}</span>
        </div>
      )}
      {expYY && (
        <div className="font-bold flex items-center justify-between">
          <span>(17){expYY}</span>
          <span className="text-[9px] font-normal text-slate-400">{expDisplay || "Expiry Date"}</span>
        </div>
      )}
      {serialNum && (
        <div className="font-bold flex items-center justify-between">
          <span>(21){serialNum}</span>
          <span className="text-[9px] font-normal text-slate-400">Serial Number</span>
        </div>
      )}

      {/* Divider & Full Product String */}
      <div className="border-t border-slate-200/80 my-1.5 pt-1.5 text-[10px] text-slate-600 font-mono break-all leading-normal">
        <span className="font-semibold text-slate-500">Product string: </span>
        <span className="font-bold text-slate-800">{productString}</span>
      </div>
    </div>
  );
};


// Helper function for building barcode URLs removed in favor of local client-side bwip-js rendering


const generateSchema = z.object({
  productId: z.coerce.number().min(1, "Product is required"),
  batchId: z.coerce.number().min(1, "Batch is required"),
  level: z.enum(["unit", "l1", "l2", "shipper", "pallet"]),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1").max(5000, "Maximum 5,000 units"),
});

type CodesSortKey = "productName" | "batchNumber" | "total" | "createdAt";
const V2_PER_PAGE = 10;

export default function Codes() {
  const { data: user } = useGetCurrentUser();
  const { datamatrixUrlMode } = useDatamatrixUrlMode();
  const { hidePackagingLevel } = usePackagingLevelVisibility();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  // key = "batchId|createdAt" so only the clicked run shows the spinner (a batch can have several runs)
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [viewRow, setViewRow] = useState<any | null>(null);
  const [sortKey, setSortKey] = useState<CodesSortKey | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [viewCodesDialogOpen, setViewCodesDialogOpen] = useState(false);
  const [viewBatchId, setViewBatchId] = useState<number | null>(null);
  const [viewBatchNumber, setViewBatchNumber] = useState<string>("");
  const [viewCodesList, setViewCodesList] = useState<any[]>([]);
  const [loadingViewCodes, setLoadingViewCodes] = useState(false);
  const [gridCols, setGridCols] = useState(3);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const handleViewBatch = async (batchId: number, batchNumber: string, createdAt?: string) => {
    setViewBatchId(batchId);
    setViewBatchNumber(batchNumber);
    setViewCodesDialogOpen(true);
    setLoadingViewCodes(true);
    try {
      const queryParams = new URLSearchParams({
        batchId: batchId.toString(),
        limit: "5000"
      });
      if (createdAt) {
        queryParams.append("createdAt", createdAt);
      }
      const response = await fetch(`/api/codes?${queryParams.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch codes");
      const codesList = await response.json();
      setViewCodesList(codesList || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load codes for batch");
    } finally {
      setLoadingViewCodes(false);
    }
  };

  // Filters State
  const [search, setSearch] = useState("");
  const [filterProductId, setFilterProductId] = useState<number | undefined>();
  const [filterBatchId, setFilterBatchId] = useState<number | undefined>();
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // API Data Hooks
  const { data: products = [] } = useListProducts();
  const { data: batches = [] } = useListBatches({});
  const { data: reportData = [], isLoading: isLoadingReport } = useGetProductReport();
  const generateCodes = useGenerateCodes();

  // Reset all filters
  const handleClearFilters = () => {
    setSearch("");
    setFilterProductId(undefined);
    setFilterBatchId(undefined);
    setCurrentPage(1);
    toast.success("Filters reset successfully");
  };

  // Helper to format creation dates from batches
  const formatGenerationDate = (dateStr?: string) => {
    if (!dateStr) return "N/A";
    try {
      return format(new Date(dateStr), "dd MMM yyyy, HH:mm");
    } catch {
      return dateStr;
    }
  };

  // Handle single batch codes download as CSV
  const handleDownloadBatch = async (batchId: number, batchNumber: string, createdAt?: string, total?: number) => {
    setDownloadingKey(`${batchId}|${createdAt || ""}`);
    try {
      // Owner decision (2026-11-23): download ALL codes of the run (was capped at 5,000).
      // The API's /codes route has no upper cap on `limit`.
      const queryParams = new URLSearchParams({
        batchId: batchId.toString(),
        limit: String(total && total > 0 ? total : 1000000)
      });
      if (createdAt) {
        queryParams.append("createdAt", createdAt);
      }
      const response = await fetch(`/api/codes?${queryParams.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch codes");
      const codesList = await response.json();
      
      if (!codesList || codesList.length === 0) {
        toast.error("No codes found in this batch to download");
        return;
      }

      // Convert to CSV
      const headers = ["Serial Number / SSCC", "Level", "Raw GS1 String", "Created At", "Mapped", "Location"];
      const csvContent = [
        headers.join(","),
        ...codesList.map((c: any) => [
          `"${c.serialNumber || c.ssccCode || ''}"`,
          `"${c.level}"`,
          `"${c.rawString}"`,
          `"${c.createdAt}"`,
          `"${c.mapped ? 'Yes' : 'No'}"`,
          `"${c.locationName || ''}"`
        ].join(","))
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `codes_batch_${batchNumber}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success(`Downloaded ${codesList.length} codes successfully`);
    } catch (err) {
      console.error(err);
      toast.error("Failed to download codes for batch");
    } finally {
      setDownloadingKey(null);
    }
  };

  // Export current summary table view as CSV
  const handleExportReport = () => {
    if (filteredReport.length === 0) {
      toast.error("No data available to export");
      return;
    }
    const headers = ["Product Name", "SKU ID", "Batch", "Total QR Codes", "Created Date"];
    const csvContent = [
      headers.join(","),
      ...filteredReport.map(row => [
        `"${row.productName}"`,
        `"${row.size}"`,
        `"${row.batchNumber}"`,
        `"${row.total}"`,
        `"${formatGenerationDate(row.createdAt)}"`
      ].join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `generate_codes_summary_report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Summary report exported successfully");
  };

  // Form definition for Generate Codes
  const form = useForm<z.infer<typeof generateSchema>>({
    resolver: zodResolver(generateSchema),
    defaultValues: { level: "unit", quantity: 100 },
  });

  const onGenerateSubmit = (values: z.infer<typeof generateSchema>) => {
    const { productId, ...payload } = values;
    generateCodes.mutate({ data: payload as any }, {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getListCodesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetProductReportQueryKey() });
        toast.success(`Generated ${res.generated} codes`);
        form.reset({ ...values, quantity: 100 });
        setGenerateDialogOpen(false);
      },
      onError: (error: any) => {
        toast.error(error?.data?.error || "Failed to generate codes");
      }
    });
  };

  // Frontend filtering logic
  const filteredReport = reportData.filter((row) => {
    if (filterProductId && row.productId !== filterProductId) return false;
    if (filterBatchId && row.batchId !== filterBatchId) return false;
    if (search) {
      const searchLower = search.toLowerCase();
      const matchProduct = row.productName?.toLowerCase().includes(searchLower);
      const matchBatch = row.batchNumber?.toLowerCase().includes(searchLower);
      const matchSku = row.size?.toLowerCase().includes(searchLower);
      return matchProduct || matchBatch || matchSku;
    }
    return true;
  });

  // Pagination calculation
  const totalRecords = filteredReport.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalRecords);
  const currentItems = filteredReport.slice(startIndex, endIndex);

  // ---------- v2 presentation (same data and actions) ----------
  // Each report row = one code-generation run of a batch. Run numbers are counted per batch, oldest = Run 1.
  const runInfo = (() => {
    const byBatch: Record<string, any[]> = {};
    (reportData as any[]).forEach((r) => {
      (byBatch[r.batchId] = byBatch[r.batchId] || []).push(r);
    });
    const info = new Map<any, { run: number; runs: number }>();
    Object.values(byBatch).forEach((rows) => {
      const sorted = [...rows].sort((x, y) => String(x.createdAt || "").localeCompare(String(y.createdAt || "")));
      sorted.forEach((r, i) => info.set(r, { run: i + 1, runs: sorted.length }));
    });
    return info;
  })();
  const todayIso = format(new Date(), "yyyy-MM-dd");
  const batchById = (id: number) => (batches as any[]).find((b) => b.id === id);
  const isExpiredBatch = (b: any) => Boolean(b?.expiryDate && String(b.expiryDate).slice(0, 10) < todayIso);
  const skuOfProduct = (productId: number) => (products as any[]).find((p) => p.id === productId)?.skuId;
  const sortedReport = sortKey
    ? [...filteredReport].sort((x: any, y: any) => {
        const vx = x[sortKey], vy = y[sortKey];
        return (typeof vx === "number" && typeof vy === "number" ? vx - vy : String(vx ?? "").localeCompare(String(vy ?? ""))) * sortDir;
      })
    : [...filteredReport].sort((x: any, y: any) => String(y.createdAt || "").localeCompare(String(x.createdAt || ""))); // newest first
  const v2Pages = Math.max(1, Math.ceil(sortedReport.length / V2_PER_PAGE));
  const v2Page = Math.min(currentPage, v2Pages);
  const v2Rows = sortedReport.slice((v2Page - 1) * V2_PER_PAGE, v2Page * V2_PER_PAGE);
  const toggleSort = (key: CodesSortKey) => {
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
  const SortHead = ({ k, label, right }: { k: CodesSortKey; label: string; right?: boolean }) => (
    <th className={right ? "r" : undefined} aria-sort={sortKey === k ? (sortDir === 1 ? "ascending" : "descending") : undefined}>
      <button type="button" className={cn("srt", sortKey === k && "on")} onClick={() => toggleSort(k)}>
        {label}
        {sortKey === k ? (sortDir === 1 ? <ChevronUp /> : <ChevronDown />) : <ChevronsUpDown />}
      </button>
    </th>
  );
  const pageList = (() => {
    const out: (number | "…")[] = [];
    for (let n = 1; n <= v2Pages; n++) {
      if (v2Pages <= 7 || n === 1 || n === v2Pages || Math.abs(n - v2Page) <= 1) out.push(n);
      else if (out[out.length - 1] !== "…") out.push("…");
    }
    return out;
  })();
  const productOptions = [{ value: "all", label: "All products", isAll: true }, ...(products as any[]).map((p) => ({ value: String(p.id), label: p.name, sub: p.skuId }))];
  // Batch filter lists only batches that already have generated codes (and belong to the chosen product)
  const reportBatchIds = new Set((reportData as any[]).map((r) => r.batchId));
  const batchOptions = [
    { value: "all", label: "All batches", isAll: true },
    ...(batches as any[])
      .filter((b) => reportBatchIds.has(b.id) && (!filterProductId || b.productId === filterProductId))
      .map((b) => ({
        value: String(b.id),
        label: b.batchNumber,
        sub: !filterProductId ? (products as any[]).find((p) => p.id === b.productId)?.name : undefined,
        tag: isExpiredBatch(b) ? "Expired" : undefined,
        tagTone: "bad" as const,
      })),
  ];
  const rowKey = (row: any) => `${row.batchId}|${row.createdAt || ""}`;
  const fmtNum = (n: number) => new Intl.NumberFormat("en-IN").format(Number(n) || 0);
  // v3 KPI cards (owner, 2026-12-07): totals from the code runs already loaded (all runs, not the filters); no new API.
  // v4: same totals; icons are presentation only.
  const kpis: { label: string; value: number; note: string; icon: typeof QrCode }[] = [
    { label: "Code runs", value: (reportData as any[]).length, note: "Generation requests", icon: List },
    { label: "QR codes", value: (reportData as any[]).reduce((sum, r) => sum + (Number(r.total) || 0), 0), note: "Generated in all runs", icon: QrCode },
    { label: "Batches", value: reportBatchIds.size, note: "With generated codes", icon: Layers },
    { label: "Products", value: new Set((reportData as any[]).map((r) => r.productId)).size, note: "With generated codes", icon: Package },
  ];

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v3: eyebrow instead of the breadcrumb (owner, 2026-12-07). Was:
        <nav className="bc" aria-label="Breadcrumb">
          <a href="#">Production</a>
          <ChevronRight />
          <span>Generate codes</span>
        </nav>
        */}
        {/* v4 (owner, 2026-12-07): light hero card with title, actions and KPI cards. */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Production</span>
              {/* Was: "Generate Product Codes" / "Manage and track unique serialization codes for product inventory." */}
              <h1>Generate codes</h1>
              <p>Every QR code run, by product and batch. View or download the codes of any run.</p>
            </div>
            <div className="ph-a">
              {/* v4: Export moved here from the toolbar (same handler, same count). */}
              <button type="button" className="btn2" onClick={handleExportReport}>
                <Download /> <span>Export CSV ({filteredReport.length})</span>
              </button>
              <button type="button" className="btn" onClick={() => setLocation("/production/codes/new")}>
                <Plus /> Generate new
              </button>
            </div>
          </div>

          <section className="kpis" aria-label="Overview">
            {kpis.map((k) => (
              <div className="kpi" key={k.label}>
                <i className="ki" aria-hidden="true"><k.icon /></i>
                <span>{k.label}</span>
                {isLoadingReport ? <span className="sk" style={{ width: 48, height: 22 }} /> : <b>{fmtNum(k.value)}</b>}
                <small title={k.note}>{isLoadingReport ? <>&nbsp;</> : k.note}</small>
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
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              placeholder="Search product, SKU or batch no."
              aria-label="Search by product, SKU or batch"
            />
          </label>
          <div className="tbp">
            <ComboBox
              ariaLabel="Product"
              options={productOptions}
              value={filterProductId ? String(filterProductId) : "all"}
              onChange={(v) => {
                setFilterProductId(v === "all" ? undefined : parseInt(v));
                setFilterBatchId(undefined); // Reset batch when product changes
                setCurrentPage(1);
              }}
              placeholder="All products"
              searchPlaceholder="Search by name or SKU..."
              countNoun="products"
              countNounOne="product"
              emptyText="No products found"
            />
          </div>
          <div className="tbp">
            <ComboBox
              ariaLabel="Batch"
              options={batchOptions}
              value={filterBatchId ? String(filterBatchId) : "all"}
              onChange={(v) => { setFilterBatchId(v === "all" ? undefined : parseInt(v)); setCurrentPage(1); }}
              placeholder="All batches"
              searchPlaceholder="Search batch no..."
              countNoun="batches"
              countNounOne="batch"
              emptyText="No batches found"
            />
          </div>
          <button type="button" className="btn2" onClick={handleClearFilters} title="Reset filters">
            <RotateCcw /> Reset
          </button>
          {/* v4: Export CSV moved to the hero (same button). Was here:
          <span className="sp" />
          <button type="button" className="btn2" onClick={handleExportReport}>…Export CSV ({filteredReport.length})</button>
          */}
        </div>

        <div className="tw3">
          <table className="tbl tbl3">
            <colgroup>
              <col style={{ width: "33%" }} />
              <col style={{ width: "26%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "16%" }} />
              <col style={{ width: "12%" }} />
            </colgroup>
            <thead>
              <tr>
                <SortHead k="productName" label="Product · SKU" />
                <SortHead k="batchNumber" label="Batch" />
                <SortHead k="total" label="Total QR codes" right />
                <SortHead k="createdAt" label="Created" />
                <th className="r"><span className="vh">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoadingReport ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td><div className="nm"><div><span className="sk" style={{ width: 180 }} /><span className="sk" style={{ width: 80, height: 8, marginTop: 8 }} /></div></div></td>
                    <td><span className="sk" style={{ width: 140 }} /></td>
                    <td className="r"><span className="sk" style={{ width: 60, marginLeft: "auto" }} /></td>
                    <td><span className="sk" style={{ width: 120 }} /></td>
                    <td />
                  </tr>
                ))
              ) : (reportData as any[]).length === 0 ? (
                <tr>
                  <td colSpan={5} className="et">
                    <div className="empty">
                      <div className="ei"><QrCode /></div>
                      <p>No codes generated yet</p>
                      <span>Generate codes for a batch to see them here.</span>
                      <button type="button" className="btn" onClick={() => setLocation("/production/codes/new")}><Plus /> Generate new</button>
                    </div>
                  </td>
                </tr>
              ) : v2Rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No code runs match your filters</p>
                      <span>Try a different search or reset the filters.</span>
                      <button type="button" className="btn2" onClick={handleClearFilters}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : (
                v2Rows.map((row: any) => {
                  const info = runInfo.get(row);
                  const b = batchById(row.batchId);
                  const busy = downloadingKey === rowKey(row);
                  return (
                    <tr key={rowKey(row)}>
                      <td>
                        <div className="nm">
                          <div>
                            <b title={row.productName}>{row.productName}</b>
                            <span className="sku">{row.size || skuOfProduct(row.productId)}</span>
                          </div>
                        </div>
                      </td>
                      {/* v3 QC: this cell may wrap so the Run / Expired tags are never cut off. */}
                      <td className="wr">
                        <span className="bno">{row.batchNumber}</span>
                        {info && info.runs > 1 && <span className="run" title={`Run ${info.run} of ${info.runs} for this batch`}>Run {info.run}</span>}
                        {isExpiredBatch(b) && <span className="pill bad sm">Expired</span>}
                      </td>
                      <td className="r"><span className="qn">{fmtNum(row.total)}</span></td>
                      <td><span className="muted">{formatGenerationDate(row.createdAt)}</span></td>
                      <td>
                        <div className="ra">
                          <button type="button" className="ib" title="View batch QR codes" onClick={() => { setViewRow(row); handleViewBatch(row.batchId, row.batchNumber, row.createdAt); }}>
                            <Eye />
                          </button>
                          <button
                            type="button"
                            className={cn("ib", busy && "busy")}
                            disabled={busy}
                            title={busy ? "Preparing CSV…" : `Download all ${fmtNum(row.total)} codes as CSV`}
                            onClick={() => handleDownloadBatch(row.batchId, row.batchNumber, row.createdAt, Number(row.total))}
                          >
                            {busy ? <span className="spin" /> : <Download />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isLoadingReport && sortedReport.length > 0 && (
          <div className="pgr">
            <span>
              Showing <b>{(v2Page - 1) * V2_PER_PAGE + 1}–{Math.min(sortedReport.length, v2Page * V2_PER_PAGE)}</b> of <b>{fmtNum(sortedReport.length)}</b> records
            </span>
            <div className="pgb">
              <button type="button" className="pgn" disabled={v2Page === 1} onClick={() => setCurrentPage(v2Page - 1)} title="Previous"><ChevronLeft /></button>
              {pageList.map((n, i) =>
                n === "…" ? (
                  <span key={`e${i}`} className="pge">…</span>
                ) : (
                  <button type="button" key={n} className={cn("pgn", n === v2Page && "on")} onClick={() => setCurrentPage(n)} aria-current={n === v2Page ? "page" : undefined}>{n}</button>
                )
              )}
              <button type="button" className="pgn" disabled={v2Page === v2Pages} onClick={() => setCurrentPage(v2Page + 1)} title="Next"><ChevronRight /></button>
            </div>
          </div>
        )}
      </section>

      {/* dialog modal for Generate New */}
      <Dialog open={generateDialogOpen} onOpenChange={setGenerateDialogOpen}>
        <DialogContent className="sm:max-w-[550px] bg-white border border-[#E2E8F0] rounded-xl shadow-lg">
          <DialogHeader className="border-b border-[#E2E8F0] pb-3">
            <DialogTitle className="text-lg font-bold text-midnight-navy">Generate New Serialization Codes</DialogTitle>
            <DialogDescription className="text-sm text-[#434655]">
              Select product details and quantity to initialize new secure serialization codes.
            </DialogDescription>
          </DialogHeader>
          
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onGenerateSubmit)} className="space-y-6 py-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                
                {/* Product Select */}
                <FormField control={form.control} name="productId" render={({ field }) => (
                  <FormItem className="space-y-1.5 col-span-2">
                    <FormLabel className="text-[10px] font-bold text-[#737686] uppercase tracking-widest flex items-center gap-1">
                      Product Name <span className="text-red-500">*</span>
                    </FormLabel>
                    <Select 
                      onValueChange={(val) => {
                        field.onChange(Number(val));
                        form.setValue("batchId", undefined as any);
                      }} 
                      value={field.value?.toString() || ""}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-10 rounded-lg focus:ring-0 text-sm text-[#0F172A]">
                          <SelectValue placeholder="Select Product" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {products.map(p => (
                          <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />

                {/* SKU Select (linked to product) */}
                <FormField control={form.control} name="productId" render={({ field }) => (
                  <FormItem className="space-y-1.5 col-span-2">
                    <FormLabel className="text-[10px] font-bold text-[#737686] uppercase tracking-widest flex items-center gap-1">
                      SKU ID <span className="text-red-500">*</span>
                    </FormLabel>
                    <Select 
                      onValueChange={(val) => {
                        field.onChange(Number(val));
                        form.setValue("batchId", undefined as any);
                      }} 
                      value={field.value?.toString() || ""}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-10 rounded-lg focus:ring-0 text-sm text-[#0F172A]">
                          <SelectValue placeholder="Select SKU" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {products.map(p => (
                          <SelectItem key={p.id} value={p.id.toString()}>{p.skuId} ({p.skuSize || "No Size"})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />

                {/* Batch No Select */}
                <FormField control={form.control} name="batchId" render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-[10px] font-bold text-[#737686] uppercase tracking-widest flex items-center gap-1">
                      Batch No <span className="text-red-500">*</span>
                    </FormLabel>
                    <Select 
                      onValueChange={(val) => field.onChange(Number(val))} 
                      value={field.value?.toString() || ""}
                      disabled={!form.watch("productId")}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-10 rounded-lg focus:ring-0 text-sm text-[#0F172A] disabled:opacity-50">
                          <SelectValue placeholder="Select Active Batch" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {batches
                          .filter(b => b.productId === Number(form.watch("productId")))
                          .map(b => (
                            <SelectItem key={b.id} value={b.id.toString()}>
                              {b.batchNumber}
                            </SelectItem>
                          ))
                        }
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />

                {/* Packaging Level */}
                {!hidePackagingLevel && (
                  <FormField control={form.control} name="level" render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-[10px] font-bold text-[#737686] uppercase tracking-widest flex items-center gap-1">
                        Packaging Level <span className="text-red-500">*</span>
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-10 rounded-lg focus:ring-0 text-sm text-[#0F172A]">
                            <SelectValue placeholder="Select Level" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="unit">Unit</SelectItem>
                          <SelectItem value="l1">Level 1 (L1)</SelectItem>
                          <SelectItem value="l2">Level 2 (L2)</SelectItem>
                          <SelectItem value="shipper">Shipper</SelectItem>
                          <SelectItem value="pallet">Pallet</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}

                {/* Quantity */}
                <FormField control={form.control} name="quantity" render={({ field }) => (
                  <FormItem className="space-y-1.5 col-span-2">
                    <FormLabel className="text-[10px] font-bold text-[#737686] uppercase tracking-widest flex items-center gap-1">
                      Quantity of Code <span className="text-red-500">*</span>
                    </FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        className="w-full bg-[#F8FAFC] border border-[#E2E8F0] h-10 rounded-lg focus:border-[#2563EB] focus:ring-0 font-mono text-sm" 
                        placeholder="Enter quantity (e.g. 100)" 
                        {...field} 
                      />
                    </FormControl>
                    <p className="text-[10px] text-slate-400 italic">Maximum 5,000 units per serialization request.</p>
                    <FormMessage />
                  </FormItem>
                )} />

              </div>
              
              <DialogFooter className="pt-4 border-t border-[#E2E8F0] flex gap-2">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setGenerateDialogOpen(false)} 
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  className="bg-[#2563EB] hover:bg-[#2563EB]/90 text-white font-semibold cursor-pointer h-10" 
                  disabled={generateCodes.isPending}
                >
                  {generateCodes.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Generate Codes
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* dialog modal for View Batch QR Codes */}
      <Dialog open={viewCodesDialogOpen} onOpenChange={setViewCodesDialogOpen}>
        <DialogContent
          style={{ maxWidth: "min(1440px, calc(100vw - 40px))" }}
          className="ari-pg ari-dlg w-[calc(100vw-40px)] !max-w-[min(1440px,calc(100vw-40px))] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden rounded-[18px] border-0"
        >
          <DialogHeader className="dlg-h text-left space-y-0">
            <div>
              <DialogTitle asChild>
                <h3>
                  Batch Data Matrix codes <span className="bno">{viewBatchNumber}</span>
                  {viewRow && runInfo.get(viewRow) && runInfo.get(viewRow)!.runs > 1 && (
                    <span className="run">Run {runInfo.get(viewRow)!.run} of {runInfo.get(viewRow)!.runs}</span>
                  )}
                </h3>
              </DialogTitle>
              <DialogDescription asChild>
                <p>Showing generated secure verification Data Matrix codes for this production batch.</p>
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Controls Toolbar */}
          {!loadingViewCodes && viewCodesList.length > 0 && (
            <div className="dlg-t">
              <div className="sg" role="group" aria-label="View mode">
                <button type="button" className={cn(viewMode === "grid" && "on")} onClick={() => setViewMode("grid")}><Grid /> Grid</button>
                <button type="button" className={cn(viewMode === "list" && "on")} onClick={() => setViewMode("list")}><List /> List</button>
              </div>
              {viewMode === "grid" && (
                <div className="cols shrink-0">
                  <span className="shrink-0 whitespace-nowrap">Columns</span>
                  <Slider value={[gridCols]} onValueChange={(val) => setGridCols(val[0] || 3)} min={1} max={6} step={1} className="w-32 shrink-0 cursor-pointer" />
                  <b className="shrink-0">{gridCols}</b>
                </div>
              )}
              <span className="sp" />
              <span className="muted">
                {new Intl.NumberFormat("en-IN").format(viewCodesList.length)} codes
                {viewRow?.createdAt ? ` · generated ${formatGenerationDate(viewRow.createdAt)}` : ""}
              </span>
            </div>
          )}

          <div className="dlg-b">
            {loadingViewCodes ? (
              <div className="flex flex-col items-center justify-center h-[300px] gap-2">
                <span className="spin dk" />
                <span className="text-sm text-[#434655] font-medium animate-pulse">Loading Data Matrix codes...</span>
              </div>
            ) : viewCodesList.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[300px] text-[#737686] text-sm">
                No codes found in this batch.
              </div>
            ) : viewMode === "grid" ? (
              <div className={`grid gap-4 ${
                gridCols === 1 ? "grid-cols-1" :
                gridCols === 2 ? "grid-cols-2" :
                gridCols === 3 ? "grid-cols-3" :
                gridCols === 4 ? "grid-cols-4" :
                gridCols === 5 ? "grid-cols-5" :
                "grid-cols-6"
              }`}>
                {viewCodesList.map((code) => {
                  const parsedCode = parseGs1Raw(code.rawString);
                  const serialVal = parsedCode.serial || code.serialNumber || (code.rawString && !code.rawString.startsWith("00") && !code.rawString.startsWith("(01)") && !code.rawString.startsWith("INVALID_") ? code.rawString : "");
                  const formattedLinkCode = getCustomFormattedCodeLink(code);

                  const rawUrl = code.companyUrl || user?.companyUrl;
                  const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
                  const isVercel = window.location.hostname.endsWith(".vercel.app");
                  
                  let barcodeBaseOrigin = window.location.origin;
                  if (rawUrl) {
                    let cleaned = rawUrl.trim();
                    if (!/^https?:\/\//i.test(cleaned)) {
                      cleaned = `https://${cleaned}`;
                    }
                    cleaned = cleaned.replace(/\/+$/, "");
                    barcodeBaseOrigin = cleaned;
                  }
                  
                  let linkBaseOrigin = window.location.origin;
                  if (rawUrl && !isLocalhost && !isVercel) {
                    let cleaned = rawUrl.trim();
                    if (!/^https?:\/\//i.test(cleaned)) {
                      cleaned = `https://${cleaned}`;
                    }
                    cleaned = cleaned.replace(/\/+$/, "");
                    linkBaseOrigin = cleaned;
                  }
                  
                  const shortUrl = `${barcodeBaseOrigin}/code/${encodeURIComponent(serialVal || "5491794546E0")}`;
                  const verificationUrl = `${linkBaseOrigin}/code/${encodeURIComponent(formattedLinkCode)}`;
                  
                  return (
                    <div key={code.id} className="ccard">
                      {/* Top Centered Barcode Box - Short URL encoded for single-part Data Matrix */}
                      <div className="dmx-w">
                        <DataMatrixBarcode rawString={code.rawString} size={120} urlMode={datamatrixUrlMode} verificationUrl={shortUrl} />
                      </div>
                      
                      {/* GS1 Breakdown Text & Product String */}
                      <div className="w-full px-0.5">
                        {renderGs1Text(code, () => {
                          navigator.clipboard.writeText(code.rawString);
                          toast.success("Raw DataMatrix code copied!");
                        })}
                      </div>

                      {/* Level Badge Centered */}
                      <span className="lvl">{code.level}</span>

                      {/* Clickable verification link pill button */}
                      <a
                        href={verificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="vlink"
                        title={verificationUrl}
                      >
                        <LinkIcon className="h-3 w-3 shrink-0" />
                        <span className="truncate">{verificationUrl.replace(/^https?:\/\//, "")}</span>
                      </a>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* List View Mode */
              <div className="clist">
                {viewCodesList.map((code) => {
                  const parsedCode = parseGs1Raw(code.rawString);
                  const serialVal = parsedCode.serial || code.serialNumber || (code.rawString && !code.rawString.startsWith("00") && !code.rawString.startsWith("(01)") && !code.rawString.startsWith("INVALID_") ? code.rawString : "");
                  const formattedLinkCode = getCustomFormattedCodeLink(code);

                  const rawUrl = code.companyUrl || user?.companyUrl;
                  const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
                  const isVercel = window.location.hostname.endsWith(".vercel.app");
                  
                  let barcodeBaseOrigin = window.location.origin;
                  if (rawUrl) {
                    let cleaned = rawUrl.trim();
                    if (!/^https?:\/\//i.test(cleaned)) {
                      cleaned = `https://${cleaned}`;
                    }
                    cleaned = cleaned.replace(/\/+$/, "");
                    barcodeBaseOrigin = cleaned;
                  }
                  
                  let linkBaseOrigin = window.location.origin;
                  if (rawUrl && !isLocalhost && !isVercel) {
                    let cleaned = rawUrl.trim();
                    if (!/^https?:\/\//i.test(cleaned)) {
                      cleaned = `https://${cleaned}`;
                    }
                    cleaned = cleaned.replace(/\/+$/, "");
                    linkBaseOrigin = cleaned;
                  }
                  
                  const shortUrl = `${barcodeBaseOrigin}/code/${encodeURIComponent(serialVal || "5491794546E0")}`;
                  const verificationUrl = `${linkBaseOrigin}/code/${encodeURIComponent(formattedLinkCode)}`;
                  return (
                    <div key={code.id} className="crow">
                      <div className="dmx-w">
                        <DataMatrixBarcode rawString={code.rawString} size={90} urlMode={datamatrixUrlMode} verificationUrl={shortUrl} />
                      </div>
                      <div className="flex-1 min-w-0 space-y-2 w-full">
                        {renderGs1Text(code, () => {
                          navigator.clipboard.writeText(code.rawString);
                          toast.success("Raw DataMatrix code copied!");
                        })}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/40">
                          <span className="lvl">{code.level}</span>
                          <a
                            href={verificationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="vlink"
                            title={verificationUrl}
                          >
                            <LinkIcon className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[240px]">{verificationUrl.replace(/^https?:\/\//, "")}</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          
          <DialogFooter className="dlg-f">
            <button type="button" className="btn2" onClick={() => setViewCodesDialogOpen(false)}>Close</button>
            {viewRow && (
              <button
                type="button"
                className="btn"
                disabled={downloadingKey === rowKey(viewRow)}
                onClick={() => handleDownloadBatch(viewRow.batchId, viewRow.batchNumber, viewRow.createdAt, Number(viewRow.total))}
              >
                {downloadingKey === rowKey(viewRow) ? (
                  <><span className="spin lt" /> Preparing CSV…</>
                ) : (
                  <><Download /> Download all {new Intl.NumberFormat("en-IN").format(Number(viewRow.total) || 0)} codes (CSV)</>
                )}
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
