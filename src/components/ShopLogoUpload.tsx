"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, Store, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { prepareShopLogo } from "@/lib/image-utils";
import { cn, formatBytes } from "@/lib/utils";

interface ShopLogoUploadProps {
  value?: string;
  onChange: (base64: string | undefined) => void;
  disabled?: boolean;
  sizeLabel?: string;
}

export function ShopLogoUpload({
  value,
  onChange,
  disabled = false,
  sizeLabel,
}: ShopLogoUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [lastStats, setLastStats] = useState<{
    byteSize: number;
    width: number;
    height: number;
  } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    try {
      const result = await prepareShopLogo(file, "base64");
      if (result.logoBase64) {
        onChange(result.logoBase64);
        setLastStats({
          byteSize: result.byteSize,
          width: result.width,
          height: result.height,
        });
        toast.success(
          `Logo compressed (${result.width}x${result.height}px, ${formatBytes(result.byteSize)})`
        );
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to process logo image.";
      toast.error(message);
    } finally {
      setCompressing(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleRemove = () => {
    onChange(undefined);
    setLastStats(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <button
          type="button"
          disabled={disabled || compressing}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition-all duration-200",
            value
              ? "border-emerald-300/90 bg-white shadow-xs"
              : "border-slate-200/90 bg-slate-50/60 hover:border-emerald-400/80 hover:bg-emerald-50/40",
            (disabled || compressing) && "opacity-60 cursor-not-allowed"
          )}
          aria-label="Upload shop logo"
        >
          {compressing ? (
            <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
          ) : value ? (
            <Image
              src={value}
              alt="Shop logo preview"
              width={96}
              height={96}
              unoptimized
              className="h-full w-full object-contain p-1.5"
            />
          ) : (
            <div className="flex flex-col items-center gap-1 text-slate-400">
              <Store className="h-6 w-6" />
              <span className="text-[11px] font-medium">No logo</span>
            </div>
          )}
        </button>

        <div className="flex-1 space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            onChange={handleFileChange}
            disabled={disabled || compressing}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || compressing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50 sm:text-sm"
            >
              {value ? (
                <>
                  <Upload className="h-4 w-4 text-emerald-600" />
                  Change Logo
                </>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4 text-emerald-600" />
                  Upload Logo
                </>
              )}
            </button>

            {value && (
              <button
                type="button"
                disabled={disabled || compressing}
                onClick={handleRemove}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500">
            Auto-compressed client-side to max 200x200px (&lt; 80 KB WebP/JPEG).
            {lastStats && (
              <span className="ml-1 font-medium text-emerald-700">
                Current: {lastStats.width}x{lastStats.height}px,{" "}
                {formatBytes(lastStats.byteSize)}
              </span>
            )}
            {!lastStats && sizeLabel && (
              <span className="ml-1 font-medium text-slate-600">
                {sizeLabel}
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
