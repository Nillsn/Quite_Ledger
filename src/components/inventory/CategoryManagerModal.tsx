"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  CATEGORY_COLOR_PRESETS,
  SUGGESTED_CATEGORIES_BY_TYPE,
  createCategory,
  deleteCategory,
  updateCategory,
} from "@/lib/inventory-service";
import { cn } from "@/lib/utils";
import type { BusinessType, Category, Product } from "@/types";

interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  shopId: string;
  businessType?: BusinessType;
  categories: Category[];
  products: Product[];
}

export function CategoryManagerModal({
  open,
  onClose,
  shopId,
  businessType = "custom",
  categories,
  products,
}: CategoryManagerModalProps) {
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(CATEGORY_COLOR_PRESETS[0]);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(CATEGORY_COLOR_PRESETS[0]);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setConfirmDeleteId(null);
      setNewName("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const productCountByCategory = products.reduce<Record<string, number>>(
    (acc, prod) => {
      if (prod.categoryId) {
        acc[prod.categoryId] = (acc[prod.categoryId] ?? 0) + 1;
      }
      return acc;
    },
    {}
  );

  const existingNamesLower = new Set(
    categories.map((c) => c.name.trim().toLowerCase())
  );

  const suggestedNames = (
    SUGGESTED_CATEGORIES_BY_TYPE[businessType] ??
    SUGGESTED_CATEGORIES_BY_TYPE.custom
  ).filter((name) => !existingNamesLower.has(name.toLowerCase()));

  const handleCreate = async (nameToCreate: string) => {
    const trimmed = nameToCreate.trim();
    if (!trimmed) {
      toast.error("Please enter a category name.");
      return;
    }
    if (existingNamesLower.has(trimmed.toLowerCase())) {
      toast.error(`Category "${trimmed}" already exists.`);
      return;
    }

    setCreating(true);
    try {
      await createCategory(shopId, { name: trimmed, color: newColor });
      setNewName("");
      toast.success(`Category "${trimmed}" created.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create category."
      );
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color || CATEGORY_COLOR_PRESETS[0]);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (cat: Category) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      toast.error("Category name cannot be empty.");
      return;
    }
    const duplicate = categories.some(
      (c) =>
        c.id !== cat.id && c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      toast.error(`Category "${trimmed}" already exists.`);
      return;
    }

    setSavingEdit(true);
    try {
      await updateCategory(shopId, cat.id, { name: trimmed, color: editColor });
      setEditingId(null);
      toast.success(`Updated category "${trimmed}".`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update category."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (cat: Category) => {
    setDeletingId(cat.id);
    try {
      await deleteCategory(shopId, cat.id);
      setConfirmDeleteId(null);
      toast.success(`Deleted category "${cat.name}".`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete category."
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-title"
    >
      <div
        className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-lg sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Tag className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="category-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Manage Categories
              </h2>
              <p className="text-xs text-slate-500">
                Create, rename, or remove product categories
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Create Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate(newName);
            }}
            className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5"
          >
            <label className="block text-xs font-semibold text-slate-700">
              New Category
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Spices, Medicine/Tablets, Fish Food"
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={creating}
              />
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add
              </button>
            </div>

            {/* Color Picker */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500">
                Badge color:
              </span>
              <div className="flex items-center gap-1.5">
                {CATEGORY_COLOR_PRESETS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setNewColor(color)}
                    className={cn(
                      "h-5 w-5 rounded-full transition-transform",
                      newColor === color
                        ? "scale-110 ring-2 ring-slate-900 ring-offset-2"
                        : "opacity-80 hover:opacity-100"
                    )}
                    style={{ backgroundColor: color }}
                    aria-label={`Select color ${color}`}
                  />
                ))}
              </div>
            </div>

            {/* Quick Suggestions */}
            {suggestedNames.length > 0 && (
              <div className="pt-1">
                <p className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <Sparkles className="h-3 w-3 text-emerald-600" />
                  Quick add suggestions:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedNames.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      disabled={creating}
                      onClick={() => void handleCreate(suggestion)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                    >
                      <Plus className="h-3 w-3" />
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>

          {/* Existing Categories List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Existing Categories ({categories.length})
              </h3>
            </div>

            {categories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                No categories yet. Add your first category above.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                {categories.map((cat) => {
                  const isEditing = editingId === cat.id;
                  const isConfirmingDelete = confirmDeleteId === cat.id;
                  const count = productCountByCategory[cat.id] ?? 0;

                  return (
                    <li key={cat.id} className="p-3">
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                              autoFocus
                              disabled={savingEdit}
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(cat)}
                              disabled={savingEdit}
                              className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {savingEdit ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              disabled={savingEdit}
                              className="inline-flex h-8 items-center rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {CATEGORY_COLOR_PRESETS.map((color) => (
                              <button
                                key={color}
                                type="button"
                                onClick={() => setEditColor(color)}
                                className={cn(
                                  "h-4 w-4 rounded-full",
                                  editColor === color &&
                                    "ring-2 ring-slate-900 ring-offset-1"
                                )}
                                style={{ backgroundColor: color }}
                                aria-label={`Edit color ${color}`}
                              />
                            ))}
                          </div>
                        </div>
                      ) : isConfirmingDelete ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs text-rose-700">
                            Delete <strong>{cat.name}</strong>?
                            {count > 0 &&
                              ` ${count} product${count === 1 ? "" : "s"} will move to Uncategorized.`}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDelete(cat)}
                              disabled={deletingId === cat.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {deletingId === cat.id && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{
                                backgroundColor:
                                  cat.color || CATEGORY_COLOR_PRESETS[0],
                              }}
                            />
                            <span className="truncate text-sm font-medium text-slate-900">
                              {cat.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                              {count} {count === 1 ? "item" : "items"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(cat)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              aria-label={`Edit ${cat.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(cat.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`Delete ${cat.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
