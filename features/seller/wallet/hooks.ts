"use client";

import { useCallback, useState } from "react";

export function useWalletBalance() {
  const [balance] = useState<number>(0);
  const [pendingCommission] = useState<number>(0);
  const [unlinked] = useState<boolean>(false);
  const [loading] = useState<boolean>(false);

  const refetch = useCallback(async () => {}, []);

  return { balance, pendingCommission, unlinked, loading, refetch };
}

export function useRecharge(_refetch?: () => Promise<void>) {
  const [paying] = useState<boolean>(false);
  const recharge = useCallback(async (_amount: string) => {}, []);
  return { recharge, paying };
}
