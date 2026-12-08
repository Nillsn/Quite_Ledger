"use client";

import React, { useEffect, useState } from "react";
import { Loader2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { createQuickCustomer } from "@/lib/salesService";
import type { Customer } from "@/types";

interface QuickCustomerModalProps {
  open: boolean;
  onClose: () => void;
  shopId: string;
  onCreated: (customer: Customer) => void;
}

export function QuickCustomerModal({
  open,
  onClose,
  shopId,
  onCreated,
}: QuickCustomerModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Customer name is required.");
      return;
    }

    setSubmitting(true);
    try {
      const customer = await createQuickCustomer(shopId, {
        name: trimmedName,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(`Customer "${customer.name}" added and selected.`);
      onCreated(customer);
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create customer."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-customer-title"
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-md sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="quick-customer-title"
                className="text-base font-bold text-slate-900"
              >
                Quick Create Customer
              </h2>
              <p className="text-xs text-slate-500">
                Save profile for due tracking and purchase history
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

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          <div>
            <label
              htmlFor="quick-customer-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Customer Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="quick-customer-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Rahim Traders / Sarah Khan"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              autoFocus
              required
              disabled={submitting}
            />
          </div>

          <div>
            <label
              htmlFor="quick-customer-phone"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Phone Number{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="quick-customer-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g., +880 1711-000000"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          <div>
            <label
              htmlFor="quick-customer-address"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Address{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="quick-customer-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, area, or shop address"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          <div>
            <label
              htmlFor="quick-customer-notes"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Notes{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="quick-customer-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Credit terms or short note"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
