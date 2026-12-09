"use client";

import React, { useEffect, useState } from "react";
import { Loader2, PencilLine, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { createCustomer, updateCustomer } from "@/lib/customerService";
import type { Customer } from "@/types";

interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  shopId: string;
  editingCustomer?: Customer | null;
  onSaved?: (customer?: Customer) => void;
}

function CustomerFormModalBody({
  onClose,
  shopId,
  editingCustomer,
  onSaved,
}: Omit<CustomerFormModalProps, "open">) {
  const isEditing = Boolean(editingCustomer);

  const [name, setName] = useState(editingCustomer?.name ?? "");
  const [phone, setPhone] = useState(editingCustomer?.phone ?? "");
  const [email, setEmail] = useState(editingCustomer?.email ?? "");
  const [address, setAddress] = useState(editingCustomer?.address ?? "");
  const [notes, setNotes] = useState(editingCustomer?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Customer name is required.");
      return;
    }

    const trimmedEmail = email.trim();
    if (
      trimmedEmail &&
      !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmedEmail)
    ) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingCustomer) {
        await updateCustomer(shopId, editingCustomer.id, {
          name: trimmedName,
          phone: phone.trim() || undefined,
          email: trimmedEmail || undefined,
          address: address.trim() || undefined,
          notes: notes.trim() || undefined,
        });
        toast.success(`Updated customer "${trimmedName}".`);
        onSaved?.();
      } else {
        const created = await createCustomer(shopId, {
          name: trimmedName,
          phone: phone.trim() || undefined,
          email: trimmedEmail || undefined,
          address: address.trim() || undefined,
          notes: notes.trim() || undefined,
        });
        toast.success(`Customer "${created.name}" added.`);
        onSaved?.(created);
      }
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save customer."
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
      aria-labelledby="customer-form-modal-title"
    >
      <div
        className="animate-sheet-up flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-900/10 bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-300/90" aria-hidden="true" />
        </div>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              {isEditing ? (
                <PencilLine className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2
                id="customer-form-modal-title"
                className="text-base font-bold text-slate-900"
              >
                {isEditing ? "Edit Customer" : "Add Customer"}
              </h2>
              <p className="text-xs text-slate-500">
                {isEditing
                  ? "Update contact details without altering ledger balances"
                  : "Create a customer profile for credit sales and due tracking"}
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
              htmlFor="customer-form-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Customer Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="customer-form-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Rahim Traders / Sarah Khan"
              maxLength={120}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              autoFocus
              required
              disabled={submitting}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="customer-form-phone"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Phone{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="customer-form-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., +880 1711-000000"
                maxLength={30}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="customer-form-email"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Email{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="customer-form-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                maxLength={254}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="customer-form-address"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Address{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="customer-form-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, market, or delivery address"
              maxLength={300}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          <div>
            <label
              htmlFor="customer-form-notes"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Notes{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="customer-form-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Credit limit, preferred payment method, or notes"
              maxLength={1000}
              className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="ql-tap min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="ql-tap inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Add Customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CustomerFormModal({
  open,
  onClose,
  shopId,
  editingCustomer = null,
  onSaved,
}: CustomerFormModalProps) {
  if (!open) return null;

  return (
    <CustomerFormModalBody
      key={editingCustomer?.id ?? "new"}
      onClose={onClose}
      shopId={shopId}
      editingCustomer={editingCustomer}
      onSaved={onSaved}
    />
  );
}
