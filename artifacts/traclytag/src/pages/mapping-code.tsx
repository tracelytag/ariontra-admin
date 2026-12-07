import { useState, useEffect, useRef, Fragment } from "react";
import { Link } from "wouter";
import { 
  ChevronRight, Search, Filter, Download, Eye, ChevronLeft, QrCode, Maximize2, Loader2,
  Lock, EyeOff, ShieldCheck, Fingerprint, Smartphone, CheckCircle2, AlertCircle, ArrowRight, Printer, Check,
  Camera, Volume2, RefreshCw, Wifi, Keyboard, ClipboardList, Info, Clock, CheckCircle, ChevronDown, SlidersHorizontal, RotateCcw, Percent
} from "lucide-react";
import { ComboBox } from "@/components/ari/pickers";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import { 
  useGetProductReport, 
  useListProducts, 
  useListBatches, 
  useListLocations,
  getGetProductReportQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

// Admin-side mapping wizard is not shown (mapping happens on the mobile app / device). Set to true to bring it back.
const SHOW_ADMIN_MAPPING_WIZARD = false;
const V2_PER_PAGE = 10;
const DETAIL_PAGE = 50;

export default function MappingCode() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  
  // Real API integration
  const { data: reportData = [], isLoading: isLoadingReport } = useGetProductReport();
  const { data: products = [] } = useListProducts();
  const { data: batches = [] } = useListBatches({});
  const { data: locations = [] } = useListLocations();

  // Dropdown filter states
  const [filterProductId, setFilterProductId] = useState<string>("all");
  const [filterBatchId, setFilterBatchId] = useState<string>("all");
  const [downloadingBatch, setDownloadingBatch] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Status Details Dialog state (Mapped vs Pending popup)
  const [detailBatchId, setDetailBatchId] = useState<number | null>(null);
  const [detailBatchNumber, setDetailBatchNumber] = useState<string>("");
  const [detailCodesList, setDetailCodesList] = useState<any[]>([]);
  const [loadingDetailCodes, setLoadingDetailCodes] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "mapped" | "pending">("all");
  // v2 presentation state
  const [statusFilter, setStatusFilter] = useState<"all" | "progress" | "none" | "full">("all");
  const [groupByProduct, setGroupByProduct] = useState(true);
  const [closedGroups, setClosedGroups] = useState<Record<number, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const [detailRow, setDetailRow] = useState<any | null>(null);
  const [detailSearch, setDetailSearch] = useState("");
  const [detailShown, setDetailShown] = useState(DETAIL_PAGE);

  // Wizard state
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<"login" | "batch" | "scan" | "status">("login");
  const [selectedRow, setSelectedRow] = useState<any>(null);
  const [operatorId, setOperatorId] = useState("OP-82914");
  const [accessToken, setAccessToken] = useState("password123");
  const [showAccessToken, setShowAccessToken] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [isScanning, setIsScanning] = useState(false);
  const [isAutoScanning, setIsAutoScanning] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printSuccess, setPrintSuccess] = useState(false);

  // Live Camera and Scanner machine state
  const [inputMode, setInputMode] = useState<"camera" | "scanner_machine">("camera");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [scannerInputValue, setScannerInputValue] = useState("");
  
  // Real codes list for the active mapping wizard
  const [codesList, setCodesList] = useState<any[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("");

  // Synthesize a scan beep audio effect using Web Audio API
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(1200, audioCtx.currentTime); // 1200Hz frequency
      gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime); // volume

      oscillator.start();
      setTimeout(() => {
        oscillator.stop();
        audioCtx.close();
      }, 100); // 100ms beep
    } catch (e) {
      console.warn("Audio Context blocked or failed to initialize", e);
    }
  };

  // Enumerate cameras
  useEffect(() => {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices()
        .then(devices => {
          const videoDevices = devices.filter(device => device.kind === "videoinput");
          setCameras(videoDevices);
          if (videoDevices.length > 0 && !selectedCameraId) {
            setSelectedCameraId(videoDevices[0].deviceId);
          }
        })
        .catch(err => console.error("Error enumerating video inputs", err));
    }
  }, [isWizardOpen]);

  // Load locations default selection
  useEffect(() => {
    if (locations.length > 0 && !selectedLocationId) {
      setSelectedLocationId(locations[0].id.toString());
    }
  }, [locations, selectedLocationId]);

  // Fetch codes for the active batch in the wizard
  useEffect(() => {
    if (isWizardOpen && selectedRow?.batchId) {
      fetch(`/api/codes?batchId=${selectedRow.batchId}&limit=5000`)
        .then(res => res.json())
        .then(data => {
          setCodesList(data || []);
        })
        .catch(err => console.error("Error loading codes: ", err));
    }
  }, [isWizardOpen, selectedRow?.batchId]);

  // Map codes scan progress matching
  useEffect(() => {
    if (codesList.length > 0) {
      const mappedCount = codesList.filter(c => c.mapped).length;
      setScanProgress(mappedCount);
    }
  }, [codesList]);

  // Auto transition to status screen when batch is fully mapped
  useEffect(() => {
    if (isWizardOpen && wizardStep === "scan" && codesList.length > 0 && codesList.every(c => c.mapped)) {
      setIsAutoScanning(false);
      setTimeout(() => {
        setWizardStep("status");
      }, 800);
    }
  }, [codesList, isWizardOpen, wizardStep]);

  // Map scanned code function
  const mapScannedCode = async (codeId: number) => {
    try {
      const response = await fetch(`/api/codes/${codeId}/map`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          locationId: parseInt(selectedLocationId, 10) || 1
        })
      });
      
      if (!response.ok) throw new Error("Failed to map code");
      
      const updatedCode = await response.json();
      setCodesList(prev => prev.map(c => c.id === codeId ? { ...c, mapped: true } : c));
      toast.success(`Successfully mapped code: ${updatedCode.serialNumber || updatedCode.ssccCode}`);
      queryClient.invalidateQueries({ queryKey: getGetProductReportQueryKey() });
    } catch (err) {
      console.error("Mapping failed: ", err);
      toast.error("Failed to map scanned code");
    }
  };

  // Handle camera scanning with html5-qrcode
  useEffect(() => {
    let html5QrCode: any = null;
    const scannerId = "camera-viewfinder-element";

    if (isWizardOpen && wizardStep === "scan" && inputMode === "camera" && selectedCameraId) {
      import("html5-qrcode").then(({ Html5Qrcode }) => {
        const element = document.getElementById(scannerId);
        if (!element) return;

        html5QrCode = new Html5Qrcode(scannerId);
        const config = {
          fps: 10,
          qrbox: (width: number, height: number) => {
            const size = Math.min(width, height) * 0.7;
            return { width: size, height: size };
          }
        };

        const onScanSuccess = (decodedText: string) => {
          if (isScanning) return;

          // Normalize scanned serial code
          let searchSerial = decodedText.trim();
          if (searchSerial.includes("?")) {
            searchSerial = searchSerial.split("?")[0].trim();
          }
          if (searchSerial.includes("/code/")) {
            searchSerial = searchSerial.substring(searchSerial.indexOf("/code/") + 6);
          }
          if (searchSerial.includes("::")) {
            searchSerial = searchSerial.split("::")[1] || searchSerial;
          } else if (searchSerial.includes(":")) {
            const parts = searchSerial.split(":");
            searchSerial = parts[parts.length - 1] || searchSerial;
          }
          if (searchSerial.includes("-")) {
            const parts = searchSerial.split("-");
            if (parts.length >= 4 && parts[parts.length - 1] && parts[parts.length - 1].length >= 6) {
              searchSerial = parts[parts.length - 1];
            } else {
              const serialIndex = parts.findIndex(p => p.startsWith("21"));
              if (serialIndex > -1) {
                searchSerial = parts.slice(serialIndex).join("-").substring(2);
              } else {
                const ssccIndex = parts.findIndex(p => p.startsWith("00"));
                if (ssccIndex > -1) {
                  searchSerial = parts.slice(ssccIndex).join("-").substring(2);
                }
              }
            }
          } else if (searchSerial.includes("(21)")) {
            const match = searchSerial.match(/\(21\)([^()]+)/);
            if (match && match[1]) {
              searchSerial = match[1];
            }
          } else if (searchSerial.includes("(00)")) {
            const match = searchSerial.match(/\(00\)([^()]+)/);
            if (match && match[1]) {
              searchSerial = match[1];
            }
          } else if (searchSerial.startsWith("01") && searchSerial.length >= 18) {
            searchSerial = searchSerial.substring(18);
          } else if (searchSerial.startsWith("00") && searchSerial.length >= 20) {
            searchSerial = searchSerial.substring(2);
          }

          // Match code in current batch list
          const matchedCode = codesList.find(c => 
            c.serialNumber === searchSerial || 
            c.ssccCode === searchSerial || 
            c.rawString === searchSerial
          );

          if (!matchedCode) {
            toast.error(`Scanned code "${searchSerial}" does not belong to this batch!`);
            return;
          }

          if (matchedCode.mapped) {
            toast.info(`Code "${searchSerial}" is already mapped.`);
            return;
          }

          setIsScanning(true);
          playBeep();
          
          mapScannedCode(matchedCode.id).finally(() => {
            setIsScanning(false);
          });
        };

        const onScanFailure = () => {};

        html5QrCode.start(
          selectedCameraId,
          config,
          onScanSuccess,
          onScanFailure
        ).catch((err: any) => {
          console.warn("Html5Qrcode start failed: ", err);
        });
      });
    }

    return () => {
      if (html5QrCode && html5QrCode.isScanning) {
        html5QrCode.stop().catch((err: any) => console.error("Failed to stop scanner", err));
      }
    };
  }, [isWizardOpen, wizardStep, inputMode, selectedCameraId, codesList, isScanning]);

  // Demo auto scan generator
  useEffect(() => {
    let timer: any;
    const pendingCode = codesList.find(c => !c.mapped);
    if (isAutoScanning && isWizardOpen && wizardStep === "scan" && pendingCode) {
      timer = setTimeout(() => {
        setIsScanning(true);
        setTimeout(() => {
          setIsScanning(false);
          playBeep();
          mapScannedCode(pendingCode.id);
        }, 300);
      }, 850);
    } else if (isAutoScanning && !pendingCode) {
      setIsAutoScanning(false);
    }
    return () => clearTimeout(timer);
  }, [isAutoScanning, isWizardOpen, wizardStep, codesList]);

  const handleManualScan = () => {
    if (isScanning) return;
    const pendingCode = codesList.find(c => !c.mapped);
    if (!pendingCode) {
      toast.info("All codes in this batch are already mapped!");
      return;
    }
    setIsScanning(true);
    setTimeout(() => {
      setIsScanning(false);
      playBeep();
      mapScannedCode(pendingCode.id);
    }, 450);
  };

  const handlePrint = () => {
    setIsPrinting(true);
    setPrintSuccess(false);
    setTimeout(() => {
      setIsPrinting(false);
      setPrintSuccess(true);
    }, 1500);
  };

  const handleDownloadQR = async (batchNumber: string) => {
    setDownloadingBatch(batchNumber);
    try {
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(
        window.location.origin + "/code/" + batchNumber
      )}`;
      const response = await fetch(qrUrl);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `qrcode_${batchNumber}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Failed to download QR code image", e);
    } finally {
      setDownloadingBatch(null);
    }
  };

  // View Details popup handler (mapped vs pending codes list)
  const handleViewDetails = async (batchId: number, batchNumber: string) => {
    setDetailBatchId(batchId);
    setDetailBatchNumber(batchNumber);
    setLoadingDetailCodes(true);
    setActiveTab("all");
    setDetailSearch("");
    setDetailShown(DETAIL_PAGE);
    try {
      // Owner decision (2026-11-23): load ALL codes of the batch (was capped at 5,000). The list shows them in pages ("Load more").
      const response = await fetch(`/api/codes?batchId=${batchId}&limit=1000000`);
      if (!response.ok) throw new Error("Failed to fetch codes");
      const codes = await response.json();
      setDetailCodesList(codes || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load status details");
    } finally {
      setLoadingDetailCodes(false);
    }
  };

  const formatGenerateDate = (dateStr?: string) => {
    if (!dateStr) return "Oct 12, 2023";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return "Oct 12, 2023";
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
      });
    } catch {
      return "Oct 12, 2023";
    }
  };

  // Filtered batch report list
  const filteredReport = reportData.filter((row) => {
    if (filterProductId !== "all" && row.productId?.toString() !== filterProductId) return false;
    if (filterBatchId !== "all" && row.batchId?.toString() !== filterBatchId) return false;
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      return (
        row.productName?.toLowerCase().includes(searchLower) ||
        row.batchNumber?.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

  const totalPages = Math.ceil(filteredReport.length / itemsPerPage) || 1;
  const paginatedReport = filteredReport.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleExportXLSX = () => {
    if (filteredReport.length === 0) {
      toast.error("No data available to export");
      return;
    }
    const headers = ["Product Name", "Batch Name", "Generate Date", "Total QR", "Mapped QR", "Remaining QR", "Efficiency"];
    const rows = filteredReport.map(row => {
      const efficiency = row.total ? Math.round((row.mapped / row.total) * 100) : 0;
      return [
        `"${row.productName || ''}"`,
        `"${row.batchNumber || ''}"`,
        `"${formatGenerateDate(row.createdAt)}"`,
        `"${row.total || 0}"`,
        `"${row.mapped || 0}"`,
        `"${row.unmapped || 0}"`,
        `"${efficiency}%"`
      ].join(",");
    });
    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `mapping_code_report_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Mapping code report exported successfully");
  };

  // ---------- v2 presentation: monitoring only (owner decision 2026-11-23) ----------
  // Mapping (QR → shipper → pallet) happens on the mobile app / mapping device at the line.
  // This page shows the result. The admin "Map" wizard below is kept in code but not shown.
  const nfmt = new Intl.NumberFormat("en-IN");
  const todayIso = new Date().toISOString().slice(0, 10);
  const batchOf = (id: number) => (batches as any[]).find((b) => b.id === id);
  const isExpiredBatch = (id: number) => {
    const b = batchOf(id);
    return Boolean(b?.expiryDate && String(b.expiryDate).slice(0, 10) < todayIso);
  };
  const skuOf = (productId: number) => (products as any[]).find((p) => p.id === productId)?.skuId || "";
  const pctOf = (r: any) => (r.total ? Math.round((r.mapped / r.total) * 100) : 0);
  const statusOk = (r: any) => {
    const p = pctOf(r);
    return statusFilter === "all" || (statusFilter === "full" ? p === 100 : statusFilter === "none" ? Number(r.mapped) === 0 : p > 0 && p < 100);
  };
  const v2Rows = [...filteredReport.filter(statusOk)].sort((x: any, y: any) => String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
  const totals = v2Rows.reduce((acc: any, r: any) => ({ t: acc.t + Number(r.total || 0), m: acc.m + Number(r.mapped || 0) }), { t: 0, m: 0 });
  const totalPct = totals.t ? Math.round((totals.m / totals.t) * 100) : 0;
  const isFiltered = Boolean(searchTerm) || filterProductId !== "all" || filterBatchId !== "all" || statusFilter !== "all";
  const groupsAll = (() => {
    const g: { productId: number; name: string; rows: any[] }[] = [];
    v2Rows.forEach((r: any) => {
      let x = g.find((y) => y.productId === r.productId);
      if (!x) g.push((x = { productId: r.productId, name: r.productName, rows: [] }));
      x.rows.push(r);
    });
    return g;
  })();
  const units = groupByProduct ? groupsAll : v2Rows;
  const v2Pages = Math.max(1, Math.ceil(units.length / V2_PER_PAGE));
  const v2Page = Math.min(currentPage, v2Pages);
  const pageUnits = units.slice((v2Page - 1) * V2_PER_PAGE, v2Page * V2_PER_PAGE);
  const chipCount = (k: string) =>
    (filteredReport as any[]).filter((r) => {
      const p = pctOf(r);
      return k === "all" || (k === "full" ? p === 100 : k === "none" ? Number(r.mapped) === 0 : p > 0 && p < 100);
    }).length;
  const fmtGen = (d?: string) => {
    if (!d) return "—";
    const x = new Date(d);
    return isNaN(x.getTime()) ? "—" : x.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  };
  const Progress = ({ r }: { r: { total: number; mapped: number } }) => {
    const p = r.total ? Math.round((r.mapped / r.total) * 100) : 0;
    const full = p === 100;
    return (
      <>
        <div className={cn("prg", full && "full")}><i style={{ width: `${p}%` }} /></div>
        <span className={cn("pct", full && "full")}>{full && <Check />}{p}%</span>
      </>
    );
  };
  const statusBtn = (r: any) => (
    <div className="ra on">
      <button type="button" className="btn2 sm" title="See which codes are mapped or pending" onClick={(e) => { e.stopPropagation(); setDetailRow(r); handleViewDetails(r.batchId, r.batchNumber); }}>
        <Eye /> View status
      </button>
    </div>
  );
  const batchCell = (r: any, small?: boolean) => (
    <>
      <span className={cn("bno", small && "sm")}>{r.batchNumber}</span>
      {isExpiredBatch(r.batchId) && <span className="pill bad sm">Expired</span>}
    </>
  );
  const rowKey = (r: any) => `${r.batchId}|${r.createdAt || ""}`;
  const productOptions = [{ value: "all", label: "All products", isAll: true }, ...(products as any[]).map((p) => ({ value: p.id.toString(), label: p.name, sub: p.skuId }))];
  const batchOptions = [
    { value: "all", label: "All batches", isAll: true },
    ...(batches as any[])
      .filter((b) => filterProductId === "all" || b.productId?.toString() === filterProductId)
      .map((b) => ({ value: b.id.toString(), label: b.batchNumber, tag: isExpiredBatch(b.id) ? "Expired" : undefined, tagTone: "bad" as const })),
  ];
  const resetAll = () => {
    setSearchTerm("");
    setFilterProductId("all");
    setFilterBatchId("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };
  const doRefresh = async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: getGetProductReportQueryKey() });
      setUpdatedAt(new Date());
    } finally {
      setRefreshing(false);
    }
  };
  const updatedLabel = (() => {
    const mins = Math.floor((nowTick - updatedAt.getTime()) / 60000);
    return mins < 1 ? "just now" : mins === 1 ? "1 min ago" : `${mins} min ago`;
  })();

  return (
    <div className="ari-pg v4 sheet-sc">
      <span className="glow a" aria-hidden="true"></span>
      <span className="glow b" aria-hidden="true"></span>

      <header className="ph ent">
        {/* v3: eyebrow instead of the breadcrumb (owner, 2026-12-07). Was:
        <nav className="bc" aria-label="Breadcrumb">
          <a href="#">Production</a>
          <ChevronRight />
          <span>Mapping code</span>
        </nav>
        */}
        {/* v4 (owner, 2026-12-07): light hero card with title, actions and KPI cards. */}
        <div className="hero">
          <div className="ph-r">
            <div>
              <span className="eb">Production</span>
              {/* Was: "Mapping Code" */}
              <h1>Mapping code</h1>
              <p>Track how many QR codes of each batch are mapped into shippers and pallets.</p>
            </div>
            <div className="ph-a">
              <span className="upd">{refreshing ? "Refreshing…" : `Updated ${updatedLabel}`}</span>
              <button type="button" className="btn2" onClick={doRefresh} disabled={refreshing}>
                {refreshing ? <span className="spin" /> : <RefreshCw />} Refresh
              </button>
              {/* v4: Export moved here from the toolbar (same handler, same count). */}
              <button type="button" className="btn2" onClick={handleExportXLSX}>
                <Download /> <span>Export CSV ({filteredReport.length})</span>
              </button>
            </div>
          </div>

          {!isLoadingReport && v2Rows.length > 0 && (
            // Same 4 numbers and the same "only when rows" condition; v4 adds icons. Was: <div className="kp">.
            <section className="kpis" aria-label="Overview">
              <div className="kpi"><i className="ki" aria-hidden="true"><QrCode /></i><span>Total QR codes</span><b>{nfmt.format(totals.t)}</b><small>{isFiltered ? "Filtered list" : "All code runs"}</small></div>
              <div className="kpi"><i className="ki" aria-hidden="true"><CheckCircle2 /></i><span>Mapped</span><b className="ok">{nfmt.format(totals.m)}</b><small>Into shippers and pallets</small></div>
              <div className="kpi"><i className="ki" aria-hidden="true"><Clock /></i><span>Remaining</span><b className="wa">{nfmt.format(totals.t - totals.m)}</b><small>Not mapped yet</small></div>
              <div className="kpi"><i className="ki" aria-hidden="true"><Percent /></i><span>Overall mapped</span><b>{totalPct}%</b><span className="kbar" aria-hidden="true"><i style={{ width: `${totalPct}%` }} /></span></div>
            </section>
          )}
        </div>
      </header>

      <section className="body ent">

        <div className="tb">
          <label className="srch s3">
            <Search />
            <input
              type="text"
              placeholder="Search product or batch no."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              aria-label="Search by product or batch"
            />
          </label>
          <div className="tbp">
            <ComboBox
              ariaLabel="Product"
              options={productOptions}
              value={filterProductId}
              onChange={(v) => { setFilterProductId(v); setFilterBatchId("all"); setCurrentPage(1); }}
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
              value={filterBatchId}
              onChange={(v) => { setFilterBatchId(v); setCurrentPage(1); }}
              placeholder="All batches"
              searchPlaceholder="Search batch no..."
              countNoun="batches"
              countNounOne="batch"
              emptyText="No batches found"
            />
          </div>
          <button type="button" className="btn2" onClick={resetAll} title="Reset filters"><RotateCcw /> Reset</button>
          {/* v4: Export CSV moved to the hero (same button). Was here:
          <span className="sp" />
          <button type="button" className="btn2" onClick={handleExportXLSX}>…Export CSV ({filteredReport.length})</button>
          */}
        </div>

        <div className="fbar">
          <div className="chips2" role="group" aria-label="Mapping status">
            {([["all", "All"], ["progress", "In progress"], ["none", "Not started"], ["full", "Fully mapped"]] as const).map(([k, t]) => (
              <button type="button" key={k} className={cn(statusFilter === k && "on")} onClick={() => { setStatusFilter(k); setCurrentPage(1); }}>
                {t} <em>{chipCount(k)}</em>
              </button>
            ))}
          </div>
          <div className="sg sm" role="group" aria-label="View">
            <button type="button" className={cn(groupByProduct && "on")} onClick={() => { setGroupByProduct(true); setCurrentPage(1); }}>Group by product</button>
            <button type="button" className={cn(!groupByProduct && "on")} onClick={() => { setGroupByProduct(false); setCurrentPage(1); }}>All batches</button>
          </div>
        </div>

        <div className="tw3">
          {/* v3: columns sized by content (7–8 columns do not fit fixed widths at 1366); product names may wrap. */}
          <table className="tbl tbl3 mp">
            <thead>
              <tr>
                {groupByProduct ? <th>Product / batch</th> : (<><th>Product · SKU</th><th>Batch</th></>)}
                <th>Generated</th>
                <th className="r">Total QR</th>
                <th className="r">Mapped</th>
                <th className="r">Remaining</th>
                <th>Mapped %</th>
                <th className="r"><span className="vh">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoadingReport ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td colSpan={groupByProduct ? 7 : 8}><span className="sk" style={{ width: "60%" }} /></td>
                  </tr>
                ))
              ) : (reportData as any[]).length === 0 ? (
                <tr>
                  <td colSpan={groupByProduct ? 7 : 8} className="et">
                    <div className="empty">
                      <div className="ei"><QrCode /></div>
                      <p>No codes generated yet</p>
                      <span>Once codes are generated and mapped on the line, batches show up here.</span>
                    </div>
                  </td>
                </tr>
              ) : pageUnits.length === 0 ? (
                <tr>
                  <td colSpan={groupByProduct ? 7 : 8} className="et">
                    <div className="empty">
                      <div className="ei g"><Search /></div>
                      <p>No batches match your filters</p>
                      <span>Try a different search, status or reset the filters.</span>
                      <button type="button" className="btn2" onClick={resetAll}><RotateCcw /> Reset filters</button>
                    </div>
                  </td>
                </tr>
              ) : groupByProduct ? (
                (pageUnits as typeof groupsAll).map((g) => {
                  if (g.rows.length === 1) {
                    const r = g.rows[0];
                    return (
                      <tr key={rowKey(r)} className="one">
                        <td>
                          <div className="nm">
                            <span className="gsp" />
                            <div><b>{r.productName}</b><span className="sku">{skuOf(r.productId)}{skuOf(r.productId) ? " · " : ""}{batchCell(r, true)}</span></div>
                          </div>
                        </td>
                        <td><span className="muted">{fmtGen(r.createdAt)}</span></td>
                        <td className="r"><span className="qn">{nfmt.format(Number(r.total))}</span></td>
                        <td className="r"><b>{nfmt.format(Number(r.mapped))}</b></td>
                        <td className="r rem">{nfmt.format(Number(r.total) - Number(r.mapped))}</td>
                        <td><Progress r={r} /></td>
                        <td>{statusBtn(r)}</td>
                      </tr>
                    );
                  }
                  const t = g.rows.reduce((a, r) => a + Number(r.total || 0), 0);
                  const m = g.rows.reduce((a, r) => a + Number(r.mapped || 0), 0);
                  const open = !closedGroups[g.productId];
                  const latest = g.rows.map((r) => String(r.createdAt || "")).sort().pop();
                  return (
                    <Fragment key={g.productId}>
                      <tr className={cn("gh", open && "open")} onClick={() => setClosedGroups((c) => ({ ...c, [g.productId]: !c[g.productId] }))}>
                        <td>
                          <div className="nm">
                            <button type="button" className="gt" aria-expanded={open} title={open ? "Hide batches" : "Show batches"}><ChevronRight /></button>
                            <div><b>{g.name}</b><span className="sku">{skuOf(g.productId)} · {g.rows.length} batches</span></div>
                          </div>
                        </td>
                        <td><span className="muted">Latest {fmtGen(latest)}</span></td>
                        <td className="r"><span className="qn">{nfmt.format(t)}</span></td>
                        <td className="r"><b>{nfmt.format(m)}</b></td>
                        <td className="r rem">{nfmt.format(t - m)}</td>
                        <td><Progress r={{ total: t, mapped: m }} /></td>
                        <td />
                      </tr>
                      {open &&
                        g.rows.map((r) => (
                          <tr key={rowKey(r)} className="ch">
                            <td><span className="tree" />{batchCell(r)}</td>
                            <td><span className="muted">{fmtGen(r.createdAt)}</span></td>
                            <td className="r"><span className="qn">{nfmt.format(Number(r.total))}</span></td>
                            <td className="r">{nfmt.format(Number(r.mapped))}</td>
                            <td className="r rem">{nfmt.format(Number(r.total) - Number(r.mapped))}</td>
                            <td><Progress r={r} /></td>
                            <td>{statusBtn(r)}</td>
                          </tr>
                        ))}
                    </Fragment>
                  );
                })
              ) : (
                (pageUnits as any[]).map((r) => (
                  <tr key={rowKey(r)}>
                    <td><div className="nm"><div><b>{r.productName}</b><span className="sku">{skuOf(r.productId)}</span></div></div></td>
                    <td>{batchCell(r)}</td>
                    <td><span className="muted">{fmtGen(r.createdAt)}</span></td>
                    <td className="r"><span className="qn">{nfmt.format(Number(r.total))}</span></td>
                    <td className="r">{nfmt.format(Number(r.mapped))}</td>
                    <td className="r rem">{nfmt.format(Number(r.total) - Number(r.mapped))}</td>
                    <td><Progress r={r} /></td>
                    <td>{statusBtn(r)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!isLoadingReport && units.length > 0 && (
          <div className="pgr">
            <span>
              Showing <b>{(v2Page - 1) * V2_PER_PAGE + 1}–{Math.min(units.length, v2Page * V2_PER_PAGE)}</b> of <b>{nfmt.format(units.length)}</b> {groupByProduct ? "products" : "batches"}
            </span>
            <div className="pgb">
              <button type="button" className="pgn" disabled={v2Page === 1} onClick={() => setCurrentPage(v2Page - 1)} title="Previous"><ChevronLeft /></button>
              {Array.from({ length: v2Pages }, (_, i) => i + 1)
                .filter((n) => v2Pages <= 7 || n === 1 || n === v2Pages || Math.abs(n - v2Page) <= 1)
                .map((n, i, arr) => (
                  <Fragment key={n}>
                    {i > 0 && n - arr[i - 1] > 1 && <span className="pge">…</span>}
                    <button type="button" className={cn("pgn", n === v2Page && "on")} onClick={() => setCurrentPage(n)} aria-current={n === v2Page ? "page" : undefined}>{n}</button>
                  </Fragment>
                ))}
              <button type="button" className="pgn" disabled={v2Page === v2Pages} onClick={() => setCurrentPage(v2Page + 1)} title="Next"><ChevronRight /></button>
            </div>
          </div>
        )}
        <p className="srcn"><Info /> Mapping (QR → shipper → pallet) is done on the mobile app or the mapping device at the line. This page shows the result.</p>
      </section>

      {/* Mapping status popup (was "Mapping Audit Log": built but never opened; now opened by "View status") */}
      <Dialog open={detailBatchId !== null} onOpenChange={(open) => !open && setDetailBatchId(null)}>
        <DialogContent className="ari-pg ari-dlg sm:max-w-[820px] w-[calc(100vw-56px)] max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden rounded-[18px] border-0">
          <DialogHeader className="dlg-h text-left space-y-0">
            <div>
              <DialogTitle asChild>
                <h3>Mapping status <span className="bno">{detailBatchNumber}</span></h3>
              </DialogTitle>
              <DialogDescription asChild>
                <p>Code mapping status tracker for this batch.</p>
              </DialogDescription>
            </div>
          </DialogHeader>
          {(() => {
            const mappedN = detailCodesList.filter((c) => c.mapped).length;
            const q = detailSearch.trim().toLowerCase();
            const list = detailCodesList.filter((c) => {
              if (activeTab === "mapped" && !c.mapped) return false;
              if (activeTab === "pending" && c.mapped) return false;
              if (q && !String(c.serialNumber || c.ssccCode || "").toLowerCase().includes(q)) return false;
              return true;
            });
            return (
              <>
                <div className="au-k">
                  <div><span>Total codes</span><b>{nfmt.format(detailCodesList.length)}</b></div>
                  <div><span><CheckCircle /> Mapped</span><b className="ok">{nfmt.format(mappedN)}</b></div>
                  <div><span><Clock /> Pending</span><b className="wa">{nfmt.format(detailCodesList.length - mappedN)}</b></div>
                </div>
                <div className="au-t" role="tablist">
                  {([["all", "All codes", detailCodesList.length], ["mapped", "Mapped", mappedN], ["pending", "Pending", detailCodesList.length - mappedN]] as const).map(([k, t, n]) => (
                    <button type="button" role="tab" aria-selected={activeTab === k} key={k} className={cn(activeTab === k && "on")} onClick={() => { setActiveTab(k); setDetailShown(DETAIL_PAGE); }}>
                      {t} <em>{nfmt.format(n)}</em>
                    </button>
                  ))}
                </div>
                <div className="au-sr">
                  <label className="srch">
                    <Search />
                    <input value={detailSearch} onChange={(e) => { setDetailSearch(e.target.value); setDetailShown(DETAIL_PAGE); }} placeholder="Search serial number..." aria-label="Search serial number" />
                  </label>
                  {!loadingDetailCodes && (
                    <span className="muted">{q ? `${nfmt.format(list.length)} match${list.length === 1 ? "" : "es"}` : `Showing ${nfmt.format(Math.min(detailShown, list.length))} of ${nfmt.format(list.length)}`}</span>
                  )}
                </div>
                <div className="dlg-b">
                  {loadingDetailCodes ? (
                    <div className="empty"><span className="spin dk" /><span>Loading code list...</span></div>
                  ) : detailCodesList.length === 0 ? (
                    <div className="empty"><p>No codes found in this batch.</p></div>
                  ) : list.length === 0 ? (
                    <p className="muted" style={{ textAlign: "center", margin: "20px 0" }}>No codes match.</p>
                  ) : (
                    <>
                      {list.slice(0, detailShown).map((code) => (
                        <div key={code.id} className="au-r">
                          <span className="mono b">{code.serialNumber || code.ssccCode}</span>
                          {code.mapped ? (
                            <span className="muted">
                              Mapped {code.mappedAt ? new Date(code.mappedAt).toLocaleString("en-IN") : ""} · by {code.mappedByUsername || "Unknown"} · {code.locationName || "Default Warehouse"}
                            </span>
                          ) : (
                            <span className="muted">Not mapped yet</span>
                          )}
                          {code.mapped ? <span className="pill ok sm">Mapped</span> : <span className="pill wa sm">Pending</span>}
                        </div>
                      ))}
                      {list.length > detailShown && (
                        <button type="button" className="btn2 more2" onClick={() => setDetailShown((n) => n + DETAIL_PAGE)}>
                          Load more ({nfmt.format(Math.min(DETAIL_PAGE, list.length - detailShown))})
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            );
          })()}
          <div className="dlg-f">
            <button type="button" className="btn2" onClick={() => setDetailBatchId(null)}>Close</button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Admin "Map" wizard (operator login → configure → scan → done) — hidden in redesign (owner decision 2026-11-23):
          mapping is done on the mobile app / mapping device, not in the admin panel. Kept in code, not deleted. */}
      {SHOW_ADMIN_MAPPING_WIZARD && (
        <>
      <Dialog open={isWizardOpen} onOpenChange={(open) => {
        if (!open) {
          setIsWizardOpen(false);
          setIsAutoScanning(false);
        }
      }}>
        <DialogContent className="sm:max-w-[480px] bg-slate-900 border border-slate-800 text-slate-100 font-sans p-6 rounded-2xl shadow-2xl overflow-hidden">
          {/* Step 1: Login Form */}
          {wizardStep === "login" && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shadow-lg shadow-amber-500/5 mx-auto mb-2">
                  <Lock className="w-7 h-7" />
                </div>
                <h3 className="text-xl font-bold tracking-tight text-white">Operator Authorization</h3>
                <p className="text-slate-400 text-sm">Verify identity to initialize code mapping context</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Operator ID</label>
                  <div className="relative">
                    <Input
                      className="bg-slate-800/80 border border-slate-700 text-white rounded-xl placeholder-slate-500 h-11 focus:border-amber-500 focus-visible:ring-1 focus-visible:ring-amber-500"
                      placeholder="e.g. OP-82914"
                      value={operatorId}
                      onChange={(e) => setOperatorId(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Access Token</label>
                  <div className="relative">
                    <Input
                      type={showAccessToken ? "text" : "password"}
                      className="bg-slate-800/80 border border-slate-700 text-white rounded-xl placeholder-slate-500 h-11 focus:border-amber-500 focus-visible:ring-1 focus-visible:ring-amber-500 pr-10"
                      placeholder="Enter access token"
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      onClick={() => setShowAccessToken(!showAccessToken)}
                    >
                      {showAccessToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Biometrics */}
              <div className="bg-slate-800/30 border border-slate-800/50 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  <span>Secure Biometrics Quick Sign-In</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    variant="outline"
                    className="border-slate-700 bg-slate-800/50 hover:bg-slate-800 hover:text-white text-slate-300 rounded-xl h-11 flex items-center justify-center gap-2 text-xs"
                    onClick={() => {
                      setOperatorId("OP-BIO-99");
                      setAccessToken("biometric-authorized");
                      setWizardStep("batch");
                    }}
                  >
                    <Fingerprint className="h-4 w-4 text-amber-500" />
                    Touch ID
                  </Button>
                  <Button
                    variant="outline"
                    className="border-slate-700 bg-slate-800/50 hover:bg-slate-800 hover:text-white text-slate-300 rounded-xl h-11 flex items-center justify-center gap-2 text-xs"
                    onClick={() => {
                      setOperatorId("OP-FACE-88");
                      setAccessToken("biometric-authorized");
                      setWizardStep("batch");
                    }}
                  >
                    <Smartphone className="h-4 w-4 text-amber-500" />
                    Face ID
                  </Button>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  className="flex-1 border-slate-700 bg-slate-800/20 text-slate-400 hover:text-white rounded-xl h-11"
                  onClick={() => setIsWizardOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl h-11 flex items-center justify-center gap-2"
                  onClick={() => setWizardStep("batch")}
                >
                  <span>Authorize Access</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 2: Batch Config */}
          {wizardStep === "batch" && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shadow-lg shadow-blue-500/5 mx-auto mb-2">
                  <Smartphone className="w-7 h-7" />
                </div>
                <h3 className="text-xl font-bold tracking-tight text-white">Configure Shipper Context</h3>
                <p className="text-slate-400 text-sm">Establish product scope and scan parameters</p>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Product</label>
                    <div className="bg-slate-800/80 border border-slate-700 text-slate-350 text-slate-350 rounded-xl px-3 py-2 text-xs font-semibold leading-normal truncate h-11 flex items-center">
                      {selectedRow?.product || "Pharmaceutical A-202"}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Batch Number</label>
                    <div className="bg-slate-800/80 border border-slate-700 text-slate-350 text-slate-350 rounded-xl px-3 py-2 text-xs font-mono leading-normal h-11 flex items-center">
                      {selectedRow?.batch || "BTCH-2024-001"}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Mapping Location</label>
                  <select 
                    value={selectedLocationId}
                    onChange={(e) => setSelectedLocationId(e.target.value)}
                    className="w-full bg-slate-800/50 border border-slate-700 text-white rounded-xl px-3 h-11 text-sm focus:border-blue-500 outline-none"
                  >
                    {locations.map(loc => (
                      <option key={loc.id} value={loc.id.toString()} className="bg-slate-900 text-slate-100">
                        {loc.locationName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Shipper Unit Configuration</label>
                  <select className="w-full bg-slate-800/50 border border-slate-700 text-white rounded-xl px-3 h-11 text-sm focus:border-blue-500 outline-none">
                    <option value="1">1 Shipper Box (10 QRs)</option>
                    <option value="5">5 Shippers (50 QRs total)</option>
                    <option value="10">10 Shippers (100 QRs total)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">QR Code Capacity per Shipper</label>
                  <div className="bg-slate-800/80 border border-slate-700 text-slate-300 rounded-xl px-3 py-2 text-sm leading-normal h-11 flex items-center justify-between">
                    <span>10 QR codes / unit</span>
                    <span className="text-[10px] bg-slate-700 px-2 py-0.5 rounded text-slate-400 font-bold uppercase">Standard</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  className="flex-1 border-slate-700 bg-slate-800/20 text-slate-400 hover:text-white rounded-xl h-11"
                  onClick={() => setWizardStep("login")}
                >
                  Back
                </Button>
                <Button
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl h-11 flex items-center justify-center gap-2"
                  onClick={() => {
                    setWizardStep("scan");
                  }}
                >
                  <span>Start Mapping Device</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Scan */}
          {wizardStep === "scan" && (
            <div className="space-y-6">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-white">Mapping Terminal</h3>
                  <p className="text-slate-400 text-xs truncate max-w-[280px]">
                    {selectedRow?.product || "Pharmaceutical A-202"} ({selectedRow?.batch})
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2 py-1 rounded font-bold uppercase tracking-wider">
                    Scanner Online
                  </span>
                </div>
              </div>

              {/* Mode Selection Tabs */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950/60 rounded-xl border border-slate-800">
                <button
                  type="button"
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${inputMode === "camera" ? "bg-slate-800 text-white border border-slate-700 shadow-sm" : "text-slate-400 hover:text-slate-200"}`}
                  onClick={() => setInputMode("camera")}
                >
                  <Camera className="w-3.5 h-3.5" />
                  Device Camera
                </button>
                <button
                  type="button"
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${inputMode === "scanner_machine" ? "bg-slate-800 text-white border border-slate-700 shadow-sm" : "text-slate-400 hover:text-slate-200"}`}
                  onClick={() => setInputMode("scanner_machine")}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  Scanner Machine
                </button>
              </div>

              {/* Camera selection */}
              {inputMode === "camera" && cameras.length > 1 && (
                <div className="flex items-center gap-2 text-xs bg-slate-800/40 border border-slate-800 px-3 py-2 rounded-xl">
                  <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-slate-400 text-[11px] font-medium mr-1">Active Camera:</span>
                  <select
                    value={selectedCameraId}
                    onChange={(e) => setSelectedCameraId(e.target.value)}
                    className="bg-transparent text-white border-none outline-none cursor-pointer text-xs flex-1 font-semibold"
                  >
                    {cameras.map((camera, i) => (
                      <option key={camera.deviceId} value={camera.deviceId} className="bg-slate-900 text-slate-100">
                        {camera.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Progress Counters */}
              <div className="grid grid-cols-2 gap-4 bg-slate-800/40 border border-slate-800 rounded-xl p-3 text-center">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Mapping Location</p>
                  <p className="text-xs font-bold text-white mt-1 truncate">
                    {locations.find(l => l.id.toString() === selectedLocationId)?.locationName || "Warehouse"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Mapped Codes</p>
                  <p className="text-xl font-bold text-white mt-1">
                    {scanProgress} <span className="text-xs text-slate-500">/ {codesList.length}</span>
                  </p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-400 font-medium">
                  <span>Capacity Mapped</span>
                  <span>{codesList.length ? Math.round((scanProgress / codesList.length) * 100) : 0}%</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700">
                  <div 
                    className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full transition-all duration-300 rounded-full" 
                    style={{ width: `${codesList.length ? (scanProgress / codesList.length) * 100 : 0}%` }}
                  />
                </div>
              </div>

              {/* Scanning Viewport / Scanner Area */}
              {inputMode === "camera" ? (
                <div className="bg-slate-950 border-2 border-slate-800 rounded-2xl overflow-hidden aspect-[4/3] flex flex-col items-center justify-center relative shadow-inner group">
                  {/* html5-qrcode target container element */}
                  <div 
                    id="camera-viewfinder-element" 
                    className="absolute inset-0 w-full h-full object-cover [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
                  />

                  {/* Viewfinder crosshairs */}
                  <div className="border-t-2 border-l-2 border-emerald-500 w-6 h-6 absolute top-4 left-4 z-10" />
                  <div className="border-t-2 border-r-2 border-emerald-500 w-6 h-6 absolute top-4 right-4 z-10" />
                  <div className="border-b-2 border-l-2 border-emerald-500 w-6 h-6 absolute bottom-4 left-4 z-10" />
                  <div className="border-b-2 border-r-2 border-emerald-500 w-6 h-6 absolute bottom-4 right-4 z-10" />

                  {/* Laser scan animation line */}
                  <div className="absolute left-0 w-full h-[2px] bg-emerald-500 shadow-[0_0_10px_#10B981] top-1/2 -translate-y-1/2 z-10" />

                  {isScanning && (
                    <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center gap-3 z-20">
                      <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
                      <p className="text-xs text-emerald-400 font-mono tracking-widest uppercase">Registering Code...</p>
                    </div>
                  )}

                  {/* Scanned Success Flash Overlay */}
                  {scanProgress > 0 && !isScanning && (
                    <div className="absolute bottom-4 bg-emerald-500/80 border border-emerald-500/40 px-3 py-1.5 rounded-full text-emerald-400 text-[10px] font-mono flex items-center gap-1.5 backdrop-blur-sm z-10 animate-pulse">
                      <Check className="w-3 h-3" />
                      <span>Last Scan: Mapping Verified</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Scanner Machine Input Mode */
                <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-4 flex flex-col items-center justify-center relative min-h-[220px]">
                  <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shadow-md">
                    <Wifi className="w-8 h-8 animate-pulse" />
                  </div>
                  <div className="text-center space-y-1">
                    <h4 className="text-sm font-semibold text-white">Hardware Scan Engine</h4>
                    <p className="text-xs text-slate-400 max-w-[300px] mx-auto">
                      Plug in your USB/Wireless scanner gun. Focus the input below, then pull the trigger on a QR barcode to map it instantly.
                    </p>
                  </div>

                  <div className="w-full space-y-2">
                    <div className="relative">
                      <Input
                        autoFocus
                        className="bg-slate-800/80 border border-slate-700 text-white rounded-xl placeholder-slate-500 h-11 focus:border-amber-500 focus-visible:ring-1 focus-visible:ring-amber-500 text-center font-mono text-xs tracking-wider"
                        placeholder="👉 Click here to focus & pull scanner trigger 👈"
                        value={scannerInputValue}
                        onChange={(e) => setScannerInputValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && scannerInputValue.trim()) {
                            e.preventDefault();
                            // Decode manually
                            let searchSerial = scannerInputValue.trim();
                            if (searchSerial.includes("?")) {
                              searchSerial = searchSerial.split("?")[0].trim();
                            }
                            if (searchSerial.includes("/code/")) {
                              searchSerial = searchSerial.substring(searchSerial.indexOf("/code/") + 6);
                            }
                            if (searchSerial.includes("::")) {
                              searchSerial = searchSerial.split("::")[1] || searchSerial;
                            } else if (searchSerial.includes(":")) {
                              const parts = searchSerial.split(":");
                              searchSerial = parts[parts.length - 1] || searchSerial;
                            }
                            if (searchSerial.includes("-")) {
                              const parts = searchSerial.split("-");
                              if (parts.length >= 4 && parts[parts.length - 1] && parts[parts.length - 1].length >= 6) {
                                searchSerial = parts[parts.length - 1];
                              } else {
                                const serialIndex = parts.findIndex(p => p.startsWith("21"));
                                if (serialIndex > -1) {
                                  searchSerial = parts.slice(serialIndex).join("-").substring(2);
                                } else {
                                  const ssccIndex = parts.findIndex(p => p.startsWith("00"));
                                  if (ssccIndex > -1) {
                                    searchSerial = parts.slice(ssccIndex).join("-").substring(2);
                                  }
                                }
                              }
                            } else if (searchSerial.includes("(21)")) {
                              const match = searchSerial.match(/\(21\)([^()]+)/);
                              if (match && match[1]) {
                                searchSerial = match[1];
                              }
                            } else if (searchSerial.includes("(00)")) {
                              const match = searchSerial.match(/\(00\)([^()]+)/);
                              if (match && match[1]) {
                                searchSerial = match[1];
                              }
                            } else if (searchSerial.startsWith("01") && searchSerial.length >= 18) {
                              searchSerial = searchSerial.substring(18);
                            } else if (searchSerial.startsWith("00") && searchSerial.length >= 20) {
                              searchSerial = searchSerial.substring(2);
                            }
                            const matchedCode = codesList.find(c => 
                              c.serialNumber === searchSerial || 
                              c.ssccCode === searchSerial || 
                              c.rawString === searchSerial
                            );
                            if (matchedCode) {
                              playBeep();
                              mapScannedCode(matchedCode.id);
                            } else {
                              toast.error(`Code ${searchSerial} not found in this batch.`);
                            }
                            setScannerInputValue("");
                          }
                        }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 text-center italic">
                      Hardware scanner will auto-send code parameters followed by 'Enter' command
                    </p>
                  </div>
                </div>
              )}

              {/* Controls */}
              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  className={`flex-1 border-slate-700 bg-slate-800/20 text-slate-300 hover:bg-slate-800 hover:text-white rounded-xl h-11 flex items-center justify-center gap-2 ${isAutoScanning ? "border-emerald-500 text-emerald-400" : ""}`}
                  onClick={() => setIsAutoScanning(!isAutoScanning)}
                >
                  {isAutoScanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                      <span>Stop Auto-Scan</span>
                    </>
                  ) : (
                    <span>Auto-Scan (Demo)</span>
                  )}
                </Button>
                <Button
                  className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold rounded-xl h-11 flex items-center justify-center gap-2"
                  onClick={handleManualScan}
                  disabled={isScanning || isAutoScanning || scanProgress >= codesList.length}
                >
                  <Maximize2 className="h-4 w-4" />
                  <span>Manual Scan</span>
                </Button>
              </div>
            </div>
          )}

          {/* Step 4: Status */}
          {wizardStep === "status" && (
            <div className="space-y-6 text-center py-4">
              <div className="relative w-20 h-20 mx-auto">
                <div className="absolute inset-0 rounded-full bg-emerald-500/10 border border-emerald-500/20 animate-ping" />
                <div className="relative w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-xl shadow-emerald-500/10">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold tracking-tight text-white">Batch Mapping Finalized</h3>
                <p className="text-slate-400 text-sm">All unit-level codes successfully registered & signed</p>
              </div>

              {/* Mapping Details Receipt Card */}
              <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-4 text-left space-y-3 font-mono text-xs">
                <div className="border-b border-slate-800 pb-2 flex justify-between text-slate-500">
                  <span>METADATA FIELD</span>
                  <span>RECORD VALUE</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">PRODUCT ID</span>
                  <span className="text-white font-medium truncate max-w-[200px]">{selectedRow?.product || "Pharmaceutical A-202"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">BATCH CODE</span>
                  <span className="text-white font-medium">{selectedRow?.batch || "BTCH-2024-001"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">MAPPING LOCATION</span>
                  <span className="text-white font-medium">
                    {locations.find(l => l.id.toString() === selectedLocationId)?.locationName || "Warehouse"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">QR ASSOCIATED</span>
                  <span className="text-white font-medium">{codesList.length} / {codesList.length} Associated</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">OPERATOR ID</span>
                  <span className="text-white font-medium">{operatorId}</span>
                </div>
                <div className="flex justify-between border-t border-slate-800 pt-2 text-slate-500">
                  <span>TIMESTAMP</span>
                  <span>{new Date().toLocaleString()}</span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  className="flex-1 border-slate-700 bg-slate-800/20 text-slate-300 hover:bg-slate-800 hover:text-white rounded-xl h-11 flex items-center justify-center gap-2"
                  onClick={handlePrint}
                  disabled={isPrinting}
                >
                  {isPrinting ? (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                  ) : printSuccess ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  <span>{isPrinting ? "Printing..." : printSuccess ? "Printed!" : "Print Receipt"}</span>
                </Button>
                <Button
                  className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold rounded-xl h-11"
                  onClick={() => {
                    setIsWizardOpen(false);
                  }}
                >
                  Return to Console
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}
