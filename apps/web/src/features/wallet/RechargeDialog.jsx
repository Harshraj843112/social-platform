import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
} from '@social-platform/ui';
import { toMinor, DEFAULT_MIN_RECHARGE_MINOR } from '@social-platform/shared';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { walletKeys, showMoney } from './queries.js';

// Preset top-up amounts in minor units: ₹100 / ₹500 / ₹1000 (test coins).
const PRESETS_MINOR = [10000, 50000, 100000];

// A lightweight, accessible modal. Mounted only while open (the parent renders
// it conditionally), so it always starts fresh — no reset effect needed.
export default function RechargeDialog({ onClose }) {
  const userId = useAuth((s) => s.user?.id);
  const queryClient = useQueryClient();
  const titleId = useId();
  const dialogRef = useRef(null);
  const [amountMinor, setAmountMinor] = useState(PRESETS_MINOR[0]);
  const [custom, setCustom] = useState('');
  const [formError, setFormError] = useState(null);

  const mutation = useMutation({
    mutationFn: (minor) =>
      api.post('/wallet/recharge', { amountMinor: minor, idempotencyKey: crypto.randomUUID() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: walletKeys.balance(userId) });
      queryClient.invalidateQueries({ queryKey: walletKeys.transactions(userId) });
    },
  });

  // Focus the dialog on mount; close on Escape.
  useEffect(() => {
    dialogRef.current?.focus();
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function selectPreset(minor) {
    setCustom('');
    setFormError(null);
    setAmountMinor(minor);
  }

  function onCustomChange(value) {
    setCustom(value);
    setFormError(null);
    if (value === '') {
      setAmountMinor(0);
      return;
    }
    const rupees = Number(value);
    setAmountMinor(Number.isFinite(rupees) && rupees > 0 ? toMinor(rupees) : 0);
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      setFormError('Choose or enter an amount greater than zero.');
      return;
    }
    if (amountMinor < DEFAULT_MIN_RECHARGE_MINOR) {
      setFormError(`Minimum top-up is ${showMoney(DEFAULT_MIN_RECHARGE_MINOR)}.`);
      return;
    }
    setFormError(null);
    mutation.mutate(amountMinor);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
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
            <CardTitle id={titleId}>Top up (test)</CardTitle>
            <CardDescription>
              Sandbox mode — no real payment is taken. This simulates adding coins to your wallet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {mutation.isSuccess ? (
              <div className="space-y-4 text-center">
                <p className="text-sm text-ink">
                  Added <span className="font-semibold">{showMoney(amountMinor)}</span> in test coins.
                </p>
                <Button className="w-full" onClick={onClose}>
                  Done
                </Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <div>
                  <span className="mb-1 block text-sm font-medium text-ink">Choose an amount</span>
                  <div className="grid grid-cols-3 gap-2">
                    {PRESETS_MINOR.map((minor) => {
                      const selected = custom === '' && amountMinor === minor;
                      return (
                        <button
                          key={minor}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => selectPreset(minor)}
                          className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            selected
                              ? 'border-primary bg-primary/5 text-primary'
                              : 'border-gray-300 text-ink'
                          }`}
                        >
                          {showMoney(minor)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Input
                  label="Or enter an amount (₹)"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="1"
                  value={custom}
                  onChange={(e) => onCustomChange(e.target.value)}
                  placeholder="e.g. 250"
                />

                <p className="text-sm text-ink opacity-70">
                  You’ll add{' '}
                  <span className="font-semibold opacity-100">{showMoney(amountMinor)}</span> in test
                  coins.
                </p>

                {formError && (
                  <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                    {formError}
                  </p>
                )}
                {mutation.isError && (
                  <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                    {mutation.error?.message || 'Top-up failed. Please try again.'}
                  </p>
                )}

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={onClose}
                    disabled={mutation.isPending}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1" loading={mutation.isPending}>
                    Add {showMoney(amountMinor)}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
