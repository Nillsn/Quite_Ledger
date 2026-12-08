"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { CollectDueModal } from "@/components/customers/CollectDueModal";
import { useAuth } from "@/context/AuthContext";
import { subscribeCustomers } from "@/lib/salesService";
import type { Customer } from "@/types";

interface OpenCollectDueOptions {
  customerId?: string | null;
  lockCustomer?: boolean;
}

interface DueCollectionContextValue {
  customers: Customer[];
  totalOutstandingDue: number;
  customersWithDueCount: number;
  openCollectDueModal: (options?: OpenCollectDueOptions) => void;
  closeCollectDueModal: () => void;
}

const DueCollectionContext = createContext<
  DueCollectionContextValue | undefined
>(undefined);

export function DueCollectionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { shop, user } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [initialCustomerId, setInitialCustomerId] = useState<string | null>(
    null
  );
  const [lockCustomer, setLockCustomer] = useState(false);

  useEffect(() => {
    if (!shop?.id) return;
    return subscribeCustomers(
      shop.id,
      (data) => setCustomers(data),
      (err) => console.error("Failed to subscribe customers:", err)
    );
  }, [shop?.id]);

  const openCollectDueModal = useCallback(
    (options?: OpenCollectDueOptions) => {
      setInitialCustomerId(options?.customerId ?? null);
      setLockCustomer(Boolean(options?.lockCustomer && options?.customerId));
      setModalOpen(true);
    },
    []
  );

  const closeCollectDueModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const { totalOutstandingDue, customersWithDueCount } = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const c of customers) {
      if (c.currentDue > 0) {
        total += c.currentDue;
        count += 1;
      }
    }
    return { totalOutstandingDue: total, customersWithDueCount: count };
  }, [customers]);

  const value = useMemo<DueCollectionContextValue>(
    () => ({
      customers,
      totalOutstandingDue,
      customersWithDueCount,
      openCollectDueModal,
      closeCollectDueModal,
    }),
    [
      customers,
      totalOutstandingDue,
      customersWithDueCount,
      openCollectDueModal,
      closeCollectDueModal,
    ]
  );

  return (
    <DueCollectionContext.Provider value={value}>
      {children}
      {shop && (
        <CollectDueModal
          open={modalOpen}
          onClose={closeCollectDueModal}
          shopId={shop.id}
          userId={user?.uid}
          currency={shop.currency}
          customers={customers}
          initialCustomerId={initialCustomerId}
          lockCustomer={lockCustomer}
        />
      )}
    </DueCollectionContext.Provider>
  );
}

export function useDueCollection(): DueCollectionContextValue {
  const ctx = useContext(DueCollectionContext);
  if (!ctx) {
    throw new Error(
      "useDueCollection must be used inside <DueCollectionProvider>."
    );
  }
  return ctx;
}
