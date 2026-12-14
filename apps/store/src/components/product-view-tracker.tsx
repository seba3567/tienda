"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";

export function ProductViewTracker({
  id,
  name,
  price,
  currency,
}: {
  id: string;
  name: string;
  price: number;
  currency: string;
}) {
  useEffect(() => {
    track("view_item", { item_id: id, item_name: name, price, currency });
  }, [id, name, price, currency]);

  return null;
}
