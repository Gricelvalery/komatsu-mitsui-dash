import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Cloud,
  FileText,
  Folder,
  Search,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { deleteFile, getFileUrl, listFiles, MAX_PDF_SIZE, uploadFile, type UploadedPdf } from "@/lib/blobStorageService";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

interface LibraryFolder {
  id: string;
  name: string;
  description: string;
}

interface SharePointPdf {
  id: string;
  folderId: string;
  name: string;
  modifiedAt: string;
  author: string;
}

interface PdfSelection {
  name: string;
  url: string;
}

interface UploadingPdf {
  id: string;
  name: string;
  progress: number;
}

const folders: LibraryFolder[] = [
  { id: "reportes", name: "Reportes de gestión", description: "Informes y resultados de proyectos" },
  { id: "operaciones", name: "Operaciones", description: "Documentación operativa y de campo" },
  { id: "procedimientos", name: "Procedimientos", description: "Guías y documentos de referencia" },
];

const sharePointPdfs: SharePointPdf[] = [
  { id: "sp-01", folderId: "reportes", name: "Reporte mensual de proyectos.pdf", modifiedAt: "2026-12-18", author: "María Torres" },
  { id: "sp-02", folderId: "reportes", name: "Indicadores corporativos.pdf", modifiedAt: "2026-12-15", author: "Carlos Rojas" },
  { id: "sp-03", folderId: "reportes", name: "Resumen ejecutivo Q4.pdf", modifiedAt: "2026-12-10", author: "Ana Vargas" },
  { id: "sp-04", folderId: "operaciones", name: "Plan de mantenimiento.pdf", modifiedAt: "2026-12-20", author: "Luis Paredes" },
  { id: "sp-05", folderId: "operaciones", name: "Protocolo de seguridad.pdf", modifiedAt: "2026-12-12", author: "Rosa Medina" },
  { id: "sp-06", folderId: "operaciones", name: "Registro de equipos.pdf", modifiedAt: "2026-12-08", author: "Jorge Salas" },
  { id: "sp-07", folderId: "procedimientos", name: "Procedimiento de compras.pdf", modifiedAt: "2026-12-17", author: "Elena Díaz" },
  { id: "sp-08", folderId: "procedimientos", name: "Guía de gestión documental.pdf", modifiedAt: "2026-12-05", author: "Pedro León" },
];

const samplePdfUrl = "/biblioteca-muestra.pdf";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative w-full md:max-w-sm">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label={label} placeholder="Buscar archivos..." value={value} onChange={(event) => onChange(event.target.value)} className="pl-9" />
    </div>
  );
}

const Biblioteca = () => {
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [sharePointSearch, setSharePointSearch] = useState("");
  const [uploadsSearch, setUploadsSearch] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<UploadedPdf[]>([]);
  const [uploading, setUploading] = useState<UploadingPdf[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [activePdf, setActivePdf] = useState<PdfSelection | null>(null);
  const [fileToDelete, setFileToDelete] = useState<UploadedPdf | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [pageWidth, setPageWidth] = useState(800);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void listFiles().then(setUploadedFiles);
  }, []);

  useEffect(() => {
    if (!activePdf) return;
    const updateWidth = () => {
      setPageWidth(Math.max(280, Math.min(window.innerWidth < 768 ? window.innerWidth - 28 : window.innerWidth * 0.84, 1050)));
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [activePdf]);

  const currentFolder = folders.find((folder) => folder.id === activeFolder);
  const filteredSharePointPdfs = sharePointPdfs.filter((file) => {
    const inFolder = !activeFolder || file.folderId === activeFolder;
    return inFolder && file.name.toLowerCase().includes(sharePointSearch.trim().toLowerCase());
  });
  const showSharePointFiles = Boolean(activeFolder || sharePointSearch.trim());
  const filteredUploads = uploadedFiles.filter((file) => file.name.toLowerCase().includes(uploadsSearch.trim().toLowerCase()));

  const openSharePointPdf = (file: SharePointPdf) => {
    setPageCount(0);
    setZoom(1);
    setActivePdf({ name: file.name, url: samplePdfUrl });
  };

  const openUploadedPdf = (file: UploadedPdf) => {
    const url = getFileUrl(file.id);
    if (!url) {
      toast.error("No se pudo abrir el archivo", { description: "Vuelve a cargar el PDF e inténtalo otra vez." });
      return;
    }
    setPageCount(0);
    setZoom(1);
    setActivePdf({ name: file.name, url });
  };

  const processUploads = async (files: File[]) => {
    if (files.length === 0) return;
    const validFiles: File[] = [];
    const rejected: string[] = [];

    files.forEach((file) => {
      const isPdf = file.name.toLowerCase().endsWith(".pdf") && (!file.type || file.type === "application/pdf");
      if (!isPdf) rejected.push(`${file.name}: solo se permiten archivos PDF.`);
      else if (file.size > MAX_PDF_SIZE) rejected.push(`${file.name}: supera el límite de 50 MB.`);
      else validFiles.push(file);
    });

    if (rejected.length) toast.error("Algunos archivos no se pudieron cargar", { description: rejected.join(" ") });
    if (validFiles.length === 0) return;

    const jobs = validFiles.map((file, index) => {
      const id = `${Date.now()}-${index}-${file.name}`;
      setUploading((current) => [...current, { id, name: file.name, progress: 0 }]);
      return uploadFile(file, (progress) => {
        setUploading((current) => current.map((item) => item.id === id ? { ...item, progress } : item));
      })
        .then((result) => ({ result, error: null as string | null, id }))
        .catch((error: unknown) => ({ result: null, error: error instanceof Error ? error.message : "Error al cargar el PDF.", id }));
    });

    const results = await Promise.all(jobs);
    setUploading((current) => current.filter((item) => !results.some((result) => result.id === item.id)));
    const succeeded = results.flatMap((result) => result.result ? [result.result] : []);
    const failed = results.filter((result) => result.error);
    if (succeeded.length) {
      setUploadedFiles(await listFiles());
      toast.success(succeeded.length === 1 ? "PDF cargado correctamente" : `${succeeded.length} PDF cargados correctamente`);
    }
    if (failed.length) toast.error("No se pudieron cargar algunos archivos", { description: failed.map((result) => result.error).join(" ") });
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void processUploads(Array.from(event.currentTarget.files ?? []));
    event.currentTarget.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void processUploads(Array.from(event.dataTransfer.files));
  };

  const confirmDelete = async () => {
    if (!fileToDelete) return;
    const removed = await deleteFile(fileToDelete.id);
    if (removed) {
      setUploadedFiles(await listFiles());
      toast.success("PDF eliminado", { description: fileToDelete.name });
    } else {
      toast.error("No se pudo eliminar el PDF");
    }
    setFileToDelete(null);
  };

  return (
    <main className="min-h-[calc(100vh-68px)] w-full max-w-full overflow-x-hidden p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-primary/10 p-2.5 text-primary"><BookOpen className="h-5 w-5" /></div>
          <div>
            <h1 className="text-xl font-semibold text-foreground sm:text-2xl">Biblioteca general</h1>
            <p className="mt-1 text-sm text-muted-foreground">Consulta documentos corporativos y archivos PDF.</p>
          </div>
        </div>

        <Tabs defaultValue="sharepoint" className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl p-1 md:inline-grid md:w-auto md:grid-cols-none">
            <TabsTrigger value="sharepoint" className="h-auto min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:px-4 sm:text-sm">Opción 1: SharePoint</TabsTrigger>
            <TabsTrigger value="uploads" className="h-auto min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:px-4 sm:text-sm">Opción 2: Carga de archivos</TabsTrigger>
          </TabsList>

          <TabsContent value="sharepoint" className="mt-4 focus-visible:outline-none">
            <Card className="overflow-hidden rounded-2xl border-border/80 bg-card/95 shadow-industrial">
              <div className="flex flex-col gap-4 border-b border-border/70 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold">Biblioteca de SharePoint</h2>
                    <Badge variant="outline" className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Conectado a SharePoint</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">Vista de ejemplo de documentos corporativos, en modo de solo lectura.</p>
                </div>
                <Button asChild variant="outline" className="w-full shrink-0 border-primary/20 text-primary md:w-auto">
                  <a href="https://contoso.sharepoint.com/sites/Biblioteca" target="_blank" rel="noreferrer">
                    <Cloud className="mr-2 h-4 w-4" />Abrir en SharePoint<ChevronRight className="ml-1 h-4 w-4" />
                  </a>
                </Button>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <nav aria-label="Ruta de carpetas">
                  <ol className="flex flex-wrap items-center gap-1.5 text-sm">
                    <li><button type="button" className="font-medium text-primary hover:underline" onClick={() => setActiveFolder(null)}>Biblioteca</button></li>
                    <li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /></li>
                    <li><span className={currentFolder ? "text-muted-foreground" : "font-medium"}>General</span></li>
                    {currentFolder && <><li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /></li><li className="truncate font-medium">{currentFolder.name}</li></>}
                  </ol>
                </nav>

                <SearchField value={sharePointSearch} onChange={setSharePointSearch} label="Buscar en SharePoint" />

                {!showSharePointFiles && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {folders.map((folder) => {
                      const count = sharePointPdfs.filter((file) => file.folderId === folder.id).length;
                      return (
                        <button key={folder.id} type="button" onClick={() => { setActiveFolder(folder.id); setSharePointSearch(""); }} className="group flex min-h-28 items-start gap-3 rounded-xl border border-border/80 bg-background/70 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-industrial">
                          <span className="rounded-lg bg-primary/10 p-2.5 text-primary"><Folder className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium group-hover:text-primary">{folder.name}</span>
                            <span className="mt-1 block text-sm text-muted-foreground">{folder.description}</span>
                            <span className="mt-3 block text-xs font-medium text-muted-foreground">{count} archivos PDF</span>
                          </span>
                          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {showSharePointFiles && (
                  <>
                    <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                      <span>{sharePointSearch ? `${filteredSharePointPdfs.length} resultados` : `${filteredSharePointPdfs.length} archivos PDF`}</span>
                      {activeFolder && <span className="hidden sm:inline">Modificado · Autor</span>}
                    </div>
                    {filteredSharePointPdfs.length ? (
                      <>
                        <div className="hidden overflow-hidden rounded-xl border border-border/80 md:block">
                          <Table>
                            <TableHeader><TableRow className="bg-muted/40"><TableHead>Nombre</TableHead><TableHead>Fecha de modificación</TableHead><TableHead>Autor</TableHead><TableHead className="text-right">Tipo</TableHead></TableRow></TableHeader>
                            <TableBody>
                              {filteredSharePointPdfs.map((file) => <TableRow key={file.id} className="hover:bg-muted/30">
                                <TableCell><button type="button" onClick={() => openSharePointPdf(file)} className="flex items-center gap-2 text-left font-medium hover:text-primary"><FileText className="h-4 w-4 shrink-0 text-primary" />{file.name}</button></TableCell>
                                <TableCell>{formatDate(file.modifiedAt)}</TableCell><TableCell>{file.author}</TableCell><TableCell className="text-right"><Badge variant="secondary">PDF</Badge></TableCell>
                              </TableRow>)}
                            </TableBody>
                          </Table>
                        </div>
                        <div className="space-y-2 md:hidden">
                          {filteredSharePointPdfs.map((file) => <button key={file.id} type="button" onClick={() => openSharePointPdf(file)} className="flex w-full items-start gap-3 rounded-xl border border-border/80 bg-background p-3 text-left active:bg-muted/40">
                            <span className="rounded-lg bg-primary/10 p-2 text-primary"><FileText className="h-4 w-4" /></span>
                            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{file.name}</span><span className="mt-1 block text-xs text-muted-foreground">{formatDate(file.modifiedAt)} · {file.author}</span></span>
                            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                          </button>)}
                        </div>
                      </>
                    ) : <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No se encontraron archivos PDF.</div>}
                  </>
                )}
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="uploads" className="mt-4 focus-visible:outline-none">
            <Card className="overflow-hidden rounded-2xl border-border/80 bg-card/95 shadow-industrial">
              <div className="border-b border-border/70 p-4 sm:p-5">
                <h2 className="font-semibold">Carga de archivos</h2>
                <p className="mt-1 text-sm text-muted-foreground">Solo PDF · hasta 50 MB por archivo · los archivos se conservan en memoria durante esta sesión.</p>
              </div>

              <div className="space-y-5 p-4 sm:p-5">
                <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={handleInputChange} aria-label="Seleccionar archivos PDF" />
                <div className="hidden gap-3 md:grid md:grid-cols-[190px_1fr]">
                  <Button type="button" className="h-full min-h-32" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" />Subir PDF</Button>
                  <div onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false); }} onDrop={handleDrop} className={`flex min-h-32 flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition-colors ${isDragging ? "border-primary bg-primary/5" : "border-border bg-background/50"}`}>
                    <Upload className="mb-2 h-5 w-5 text-primary" />
                    <p className="text-sm font-medium">Arrastra y suelta tus PDF aquí</p>
                    <p className="mt-1 text-xs text-muted-foreground">Puedes seleccionar varios archivos a la vez · máximo 50 MB cada uno</p>
                  </div>
                </div>

                {uploading.length > 0 && <div className="space-y-3 rounded-xl border border-primary/15 bg-primary/5 p-3" aria-live="polite">
                  {uploading.map((item) => <div key={item.id} className="space-y-1.5"><div className="flex items-center justify-between gap-3 text-xs"><span className="min-w-0 truncate font-medium">{item.name}</span><span className="shrink-0 text-muted-foreground">{item.progress}%</span></div><Progress value={item.progress} className="h-2" /></div>)}
                </div>}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div><h3 className="font-semibold">Archivos cargados</h3><p className="mt-0.5 text-xs text-muted-foreground">{uploadedFiles.length} PDF en esta sesión</p></div>
                  <SearchField value={uploadsSearch} onChange={setUploadsSearch} label="Buscar archivos cargados" />
                </div>

                {filteredUploads.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-8 text-center">
                    <FileText className="mx-auto h-7 w-7 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-medium">{uploadsSearch ? "No hay resultados" : "Todavía no hay archivos"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{uploadsSearch ? "Prueba otra búsqueda." : "Los PDF que cargues aparecerán aquí."}</p>
                  </div>
                ) : <>
                  <div className="hidden overflow-hidden rounded-xl border border-border/80 md:block">
                    <Table>
                      <TableHeader><TableRow className="bg-muted/40"><TableHead>Nombre</TableHead><TableHead>Tamaño</TableHead><TableHead>Fecha</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
                      <TableBody>{filteredUploads.map((file) => <TableRow key={file.id} className="hover:bg-muted/30">
                        <TableCell><span className="flex items-center gap-2 font-medium"><FileText className="h-4 w-4 shrink-0 text-primary" />{file.name}</span></TableCell>
                        <TableCell>{formatSize(file.size)}</TableCell><TableCell>{formatDate(file.uploadedAt)}</TableCell>
                        <TableCell><div className="flex justify-end gap-1"><Button type="button" size="sm" variant="ghost" onClick={() => openUploadedPdf(file)}><BookOpen className="mr-1.5 h-4 w-4" />Ver</Button><Button type="button" size="icon" variant="ghost" aria-label={`Eliminar ${file.name}`} onClick={() => setFileToDelete(file)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></TableCell>
                      </TableRow>)}</TableBody>
                    </Table>
                  </div>
                  <div className="space-y-2 md:hidden">
                    {filteredUploads.map((file) => <div key={file.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-border/80 bg-background p-3">
                      <span className="rounded-lg bg-primary/10 p-2 text-primary"><FileText className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{file.name}</span><span className="mt-1 block text-xs text-muted-foreground">{formatSize(file.size)} · {formatDate(file.uploadedAt)}</span></span>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Ver ${file.name}`} onClick={() => openUploadedPdf(file)}><BookOpen className="h-4 w-4 text-primary" /></Button>
                    </div>)}
                  </div>
                </>}
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={Boolean(activePdf)} onOpenChange={(open) => { if (!open) setActivePdf(null); }}>
        <DialogContent className="left-0 top-0 grid h-dvh w-screen max-w-none translate-x-0 translate-y-0 grid-rows-[auto_1fr] gap-0 overflow-hidden rounded-none border-0 p-0 md:left-1/2 md:top-1/2 md:h-[90vh] md:w-[96vw] md:max-w-[1200px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:border">
          <DialogHeader className="flex-row items-center justify-between space-y-0 border-b bg-card px-4 py-3 pr-14 sm:px-5 sm:pr-16">
            <div className="min-w-0"><DialogTitle className="truncate text-sm sm:text-base">{activePdf?.name ?? "Visor PDF"}</DialogTitle><p className="mt-1 text-xs text-muted-foreground">Visor PDF · {pageCount || "—"} páginas</p></div>
            <div className="mr-1 flex shrink-0 items-center gap-1">
              <Button type="button" size="icon" variant="outline" aria-label="Alejar PDF" onClick={() => setZoom((current) => Math.max(0.6, Number((current - 0.2).toFixed(1))))}><ZoomOut className="h-4 w-4" /></Button>
              <span className="w-12 text-center text-xs text-muted-foreground">{Math.round(zoom * 100)}%</span>
              <Button type="button" size="icon" variant="outline" aria-label="Acercar PDF" onClick={() => setZoom((current) => Math.min(1.8, Number((current + 0.2).toFixed(1))))}><ZoomIn className="h-4 w-4" /></Button>
            </div>
          </DialogHeader>
          <div className="min-h-0 overflow-auto bg-muted/50 p-3 sm:p-5">
            <Document key={activePdf?.url} file={activePdf?.url} loading={<div className="py-10 text-center text-sm text-muted-foreground">Abriendo PDF...</div>} error={<div className="py-10 text-center text-sm text-destructive">No se pudo abrir este PDF.</div>} onLoadSuccess={({ numPages }) => setPageCount(numPages)} onLoadError={() => toast.error("No se pudo abrir este PDF.")}>
              <div className="flex flex-col items-center gap-4">
                {Array.from({ length: pageCount }, (_, index) => <Page key={`pdf-page-${index + 1}`} pageNumber={index + 1} width={Math.round(pageWidth * zoom)} renderTextLayer={false} renderAnnotationLayer={false} className="max-w-none overflow-hidden rounded-sm bg-white shadow-lg" />)}
              </div>
            </Document>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(fileToDelete)} onOpenChange={(open) => { if (!open) setFileToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>¿Eliminar este PDF?</AlertDialogTitle><AlertDialogDescription>Se quitará “{fileToDelete?.name}” de la lista de esta sesión. Esta acción no se puede deshacer.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={(event) => { event.preventDefault(); void confirmDelete(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90"><Trash2 className="mr-2 h-4 w-4" />Eliminar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
};

export default Biblioteca;