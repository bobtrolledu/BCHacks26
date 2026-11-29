"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface ImportResult {
  imported: number;
  errors: { row: number; message: string }[];
}

/** Uploads a CSV file to an import endpoint and reports which rows were skipped and why. */
export function CsvImportDialog({ endpoint, title, description, columns, buttonLabel }: {
  endpoint: string; title: string; description: string; columns: string; buttonLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    startTransition(async () => {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv: await file.text() }),
      }).catch(() => null);
      const payload = (await response?.json().catch(() => null)) as (ImportResult & { error?: string }) | null;
      if (!response || !payload || payload.imported === undefined) {
        toast.error(payload?.error ?? "The import failed. Check the file and try again.");
        return;
      }
      setResult(payload);
      if (payload.imported > 0) {
        toast.success(`Imported ${payload.imported} row${payload.imported === 1 ? "" : "s"}.`);
        router.refresh();
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) { setFile(null); setResult(null); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Upload className="size-4" aria-hidden />
          {buttonLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <p className="rounded-md bg-muted p-2 font-mono text-xs break-words">{columns}</p>
          <Input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setResult(null); }} />
          {result && (
            <div className="text-sm" role="status">
              <p className="font-medium">{result.imported} imported, {result.errors.length} skipped.</p>
              {result.errors.length > 0 && (
                <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-xs text-red-700 dark:text-red-300">
                  {result.errors.map((error) => (
                    <li key={`${error.row}-${error.message}`}>{error.row > 0 ? `Row ${error.row}: ` : ""}{error.message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Close</Button>
            <Button type="submit" disabled={pending || !file}>{pending ? "Importing…" : "Import"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
