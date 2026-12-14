"use client";

import { useState, useTransition } from "react";
import { confirmUnsubscribeAction } from "@/app/unsubscribe/actions";
import { Button } from "@/components/ui/Button";

export function UnsubscribeConfirmButton({ id }: { id: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await confirmUnsubscribeAction(id);
      if (result?.error) setError(result.error);
      else setDone(true);
    });
  }

  if (done) {
    return (
      <p className="text-sm text-[var(--color-charcoal)]/70">
        You&rsquo;re unsubscribed — we won&rsquo;t send you any more emails like this one.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <Button type="button" size="lg" fullWidth onClick={confirm} disabled={pending}>
        {pending ? "Unsubscribing…" : "Yes, Unsubscribe Me"}
      </Button>
      {error && <p className="text-sm text-[var(--color-burgundy)]">{error}</p>}
    </div>
  );
}
