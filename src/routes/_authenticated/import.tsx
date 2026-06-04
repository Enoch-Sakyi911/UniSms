import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { bulkImportStudents } from "@/lib/students.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/import")({
  component: ImportPage,
});

type Row = { index_number: string; name: string; phone_number: string; faculty?: string | null; department?: string | null; course?: string | null };

function ImportPage() {
  const fn = useServerFn(bulkImportStudents);
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>([]);
  const [filename, setFilename] = useState("");
  const [importing, setImporting] = useState(false);

  const normalize = (raw: any[]): Row[] => raw.map((r) => ({
    index_number: String(r.index_number ?? r["Index Number"] ?? r.index ?? "").trim(),
    name: String(r.name ?? r.Name ?? "").trim(),
    phone_number: String(r.phone_number ?? r.phone ?? r.Phone ?? r["Phone Number"] ?? "").trim(),
    faculty: r.faculty ?? r.Faculty ?? null,
    department: r.department ?? r.Department ?? null,
    course: r.course ?? r.Course ?? null,
  })).filter((r) => r.index_number && r.name && r.phone_number);

  const onFile = async (file: File) => {
    setFilename(file.name);
    if (file.name.endsWith(".csv")) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (res) => setRows(normalize(res.data as any[])),
      });
    } else {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet);
      setRows(normalize(json));
    }
  };

  const doImport = async () => {
    setImporting(true);
    try {
      const res = await fn({ data: { students: rows } });
      toast.success(`Imported ${res.inserted} students`);
      setRows([]); setFilename("");
      qc.invalidateQueries({ queryKey: ["students"] });
    } catch (err: any) {
      toast.error(err.message);
    } finally { setImporting(false); }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold">Import Students</h1>
        <p className="text-muted-foreground">Upload CSV or Excel. Required columns: <code className="text-xs bg-muted px-1.5 py-0.5 rounded">index_number, name, phone_number</code></p>
      </div>

      <Card className="p-8 border-dashed border-2">
        <label className="flex flex-col items-center justify-center gap-3 cursor-pointer">
          <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Upload className="w-7 h-7" />
          </div>
          <div className="text-center">
            <p className="font-medium">Click to choose a file</p>
            <p className="text-sm text-muted-foreground">CSV, XLSX, XLS up to 5MB</p>
          </div>
          <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
      </Card>

      {rows.length > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-primary" /><span className="font-medium">{filename}</span><span className="text-muted-foreground text-sm">— {rows.length} rows</span></div>
            <Button onClick={doImport} disabled={importing}>{importing && <Loader2 className="w-4 h-4 animate-spin" />} Import {rows.length} students</Button>
          </div>
          <div className="max-h-96 overflow-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Index</TableHead><TableHead>Name</TableHead><TableHead>Phone</TableHead><TableHead>Dept</TableHead><TableHead>Course</TableHead></TableRow></TableHeader>
              <TableBody>
                {rows.slice(0, 50).map((r, i) => (
                  <TableRow key={i}><TableCell className="font-mono">{r.index_number}</TableCell><TableCell>{r.name}</TableCell><TableCell className="font-mono text-sm">{r.phone_number}</TableCell><TableCell>{r.department ?? "—"}</TableCell><TableCell>{r.course ?? "—"}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
            {rows.length > 50 && <p className="text-center text-sm text-muted-foreground p-3">+ {rows.length - 50} more rows</p>}
          </div>
        </Card>
      )}
    </div>
  );
}