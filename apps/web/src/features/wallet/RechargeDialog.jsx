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
import { toMinor, DEFAULT_MIN_RECHARGE_MINOR, RECHARGE_PLANS } from '@social-platform/shared';
import { api } from '../../lib/api.js';
import { useT } from '../../lib/i18n.js';
import { useAuth } from '../../stores/auth.js';
import { walletKeys, showMoney } from './queries.js';

// Preset top-up plans (coin packs) come from the shared RECHARGE_PLANS constant,
// so business can tune them in one place. These are presentation presets only —
// the server still validates the amount and no bonus coins are credited.

// A lightweight, accessible modal. Mounted only while open (the parent renders
// it conditionally), so it always starts fresh — no reset effect needed.
export default function RechargeDialog({ onClose }) {
  const t = useT();
  const userId = useAuth((s) => s.user?.id);
  const queryClient = useQueryClient();
  const titleId = useId();
  const dialogRef = useRef(null);
  const [amountMinor, setAmountMinor] = useState(RECHARGE_PLANS[0].amountMinor);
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
      setFormError(t('recharge.chooseError'));
      return;
    }
    if (amountMinor < DEFAULT_MIN_RECHARGE_MINOR) {
      setFormError(`${t('recharge.minError')} ${showMoney(DEFAULT_MIN_RECHARGE_MINOR)}`);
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
            <CardTitle id={titleId}>{t('recharge.title')}</CardTitle>
            <CardDescription>{t('recharge.sandbox')}</CardDescription>
          </CardHeader>
          <CardContent>
            {mutation.isSuccess ? (
              <div className="space-y-4 text-center">
                <p className="text-sm text-ink">
                  {t('recharge.addedPrefix')}{' '}
                  <span className="font-semibold">{showMoney(amountMinor)}</span>{' '}
                  {t('recharge.coinsSuffix')}
                </p>
                <Button className="w-full" onClick={onClose}>
                  {t('recharge.done')}
                </Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <div>
                  <span className="mb-1 block text-sm font-medium text-ink">
                    {t('recharge.choose')}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {RECHARGE_PLANS.map((plan) => {
                      const selected = custom === '' && amountMinor === plan.amountMinor;
                      return (
                        <button
                          key={plan.amountMinor}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => selectPreset(plan.amountMinor)}
                          className={`relative rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            selected
                              ? 'border-primary bg-primary/5 text-primary'
                              : 'border-gray-300 text-ink'
                          }`}
                        >
                          {plan.popular && (
                            <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white">
                              {t('recharge.popular')}
                            </span>
                          )}
                          {showMoney(plan.amountMinor)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Input
                  label={t('recharge.orCustom')}
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="1"
                  value={custom}
                  onChange={(e) => onCustomChange(e.target.value)}
                  placeholder={t('recharge.customPlaceholder')}
                />

                <p className="text-sm text-ink opacity-70">
                  {t('recharge.willAddPrefix')}{' '}
                  <span className="font-semibold opacity-100">{showMoney(amountMinor)}</span>{' '}
                  {t('recharge.coinsSuffix')}
                </p>

                {formError && (
                  <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                    {formError}
                  </p>
                )}
                {mutation.isError && (
                  <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                    {mutation.error?.message || t('recharge.failed')}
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
                    {t('common.cancel')}
                  </Button>
                  <Button type="submit" className="flex-1" loading={mutation.isPending}>
                    {t('recharge.addBtn')} {showMoney(amountMinor)}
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
