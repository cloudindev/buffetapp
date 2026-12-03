"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Cropper, { type Area } from "react-easy-crop";
import { ImagePlus, RefreshCw, Trash2, Undo2, ZoomIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PendingPhoto = { file: File; previewUrl: string; crop: Area | null };

const MAX = 8 * 1024 * 1024;

/** Drag & drop photo picker with a 4:3 crop. The crop rect (source pixels) is sent with the file on save. */
export function PhotoField({
  currentUrl,
  removed,
  value,
  onChange,
  onRemove,
  onUndoRemove,
}: {
  currentUrl: string | null;
  removed: boolean;
  value: PendingPhoto | null;
  onChange: (v: PendingPhoto | null) => void;
  onRemove: () => void;
  onUndoRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  useEffect(() => () => {
    if (value) URL.revokeObjectURL(value.previewUrl);
  }, [value]);

  const pick = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return void toast.error("El archivo debe ser una imagen (JPG, PNG o WebP)");
    if (file.size > MAX) return void toast.error("La imagen supera los 8 MB");
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    onChange({ file, previewUrl: URL.createObjectURL(file), crop: null });
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        pick(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  if (value) {
    return (
      <div className="flex flex-col gap-3">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black">
          <Cropper
            image={value.previewUrl}
            crop={crop}
            zoom={zoom}
            aspect={4 / 3}
            maxZoom={4}
            objectFit="cover"
            showGrid
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, px) => onChange({ ...value, crop: px })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex flex-1 items-center gap-2 text-sm text-muted">
            <ZoomIn className="size-4 shrink-0" aria-hidden />
            <span className="sr-only">Zoom</span>
            <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-[var(--accent)]" aria-label="Zoom de la foto" />
          </label>
          <Button type="button" size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>
            <RefreshCw /> Otra foto
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            <Undo2 /> Descartar
          </Button>
        </div>
        <p className="text-xs text-subtle">Arrastra para encuadrar. Se guardará en 4:3 al pulsar «Guardar».</p>
        {input}
      </div>
    );
  }

  if (currentUrl && !removed) {
    return (
      <div className="group relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-surface-2">
        <Image src={currentUrl} alt="Foto actual del producto" fill unoptimized className="object-cover" />
        <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-black/70 to-transparent p-3">
          <Button type="button" size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>
            <ImagePlus /> Cambiar
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={onRemove}>
            <Trash2 /> Quitar
          </Button>
        </div>
        {input}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong bg-surface-2/50 px-6 text-center transition-colors hover:border-accent/50 hover:bg-surface-2",
          drag && "border-accent bg-accent-soft",
        )}
        data-testid="photo-dropzone"
      >
        <span className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
          <ImagePlus className="size-6" />
        </span>
        <span className="text-sm font-medium">{drag ? "Suelta la foto aquí" : "Arrastra una foto o haz clic para elegirla"}</span>
        <span className="text-xs text-subtle">JPG, PNG o WebP · máx. 8 MB · se recorta en 4:3</span>
      </button>
      {removed && currentUrl && (
        <Button type="button" size="sm" variant="ghost" className="self-start" onClick={onUndoRemove}>
          <Undo2 /> Recuperar la foto anterior
        </Button>
      )}
      {input}
    </div>
  );
}
