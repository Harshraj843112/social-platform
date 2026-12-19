import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent, Spinner } from '@social-platform/ui';
import { showMoney } from '../wallet/queries.js';
import { useGiftCatalog, useSendGift } from './useGifts.js';

// Accessible gift picker (mirrors ReportDialog's modal). Pick a gift, send it;
// the server spends the sender's coins and credits the recipient. An
// insufficient balance is surfaced with a link to the wallet.
export default function GiftDialog({ recipientId, displayName, onClose }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const catalog = useGiftCatalog();
  const send = useSendGift();

  useEffect(() => {
    dialogRef.current?.focus();
    function onKey(event) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function onSend() {
    if (!selected) return;
    send.mutate({ recipientId, giftCode: selected });
  }

  const gifts = catalog.data?.gifts ?? [];
  const insufficient = send.error?.code === 'INSUFFICIENT_BALANCE';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md outline-none"
      >
        <Card>
          <CardHeader>
            <CardTitle id={titleId}>Send a gift to {displayName}</CardTitle>
            <CardDescription>Gifts are paid from your coins; {displayName} receives them as earnings.</CardDescription>
          </CardHeader>
          <CardContent>
            {send.isSuccess ? (
              <div className="space-y-4 text-center">
                <p className="text-sm text-ink">Sent 🎉 — {displayName} will see it right away.</p>
                <Button className="w-full" onClick={onClose}>
                  Done
                </Button>
              </div>
            ) : catalog.isLoading ? (
              <div className="grid place-items-center py-8">
                <Spinner label="Loading gifts" />
              </div>
            ) : catalog.isError ? (
              <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                Could not load gifts. Please try again.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {gifts.map((gift) => {
                    const active = selected === gift.code;
                    return (
                      <button
                        key={gift.code}
                        type="button"
                        onClick={() => setSelected(gift.code)}
                        aria-pressed={active}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          active ? 'border-primary bg-primary/5' : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <span className="text-2xl" aria-hidden="true">
                          {gift.emoji}
                        </span>
                        <span className="text-xs font-medium text-ink">{gift.name}</span>
                        <span className="text-xs text-ink opacity-60">{showMoney(gift.priceMinor)}</span>
                      </button>
                    );
                  })}
                </div>

                {send.isError && (
                  <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                    {insufficient ? (
                      <>
                        Not enough coins.{' '}
                        <Link to="/wallet" className="font-medium underline">
                          Add coins
                        </Link>
                        .
                      </>
                    ) : (
                      send.error?.message || 'Could not send the gift. Please try again.'
                    )}
                  </p>
                )}

                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={send.isPending}>
                    Cancel
                  </Button>
                  <Button type="button" className="flex-1" onClick={onSend} loading={send.isPending} disabled={!selected}>
                    Send gift
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
