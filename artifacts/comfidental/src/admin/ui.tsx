import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, X } from 'lucide-react';
import type { AppointmentStatus } from '@workspace/contracts';
import { STATUS_LABELS } from '@workspace/contracts';

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-deep">{title}</h1>
        {description && <p className="mt-1 text-[14px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-white ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
          <h2 className="text-[16px] font-semibold text-deep">{title}</h2>
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

type BtnVariant = 'primary' | 'outline' | 'ghost' | 'danger';
const btnStyles: Record<BtnVariant, string> = {
  primary: 'bg-petrol text-white hover:bg-petrol-hover',
  outline: 'border border-line bg-white text-deep hover:bg-ice',
  ghost: 'text-petrol hover:bg-ice',
  danger: 'bg-error text-white hover:bg-[#8f1f18]',
};

export function Button({ variant = 'primary', busy, className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-lg text-[14px] font-semibold transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${btnStyles[variant]} ${className}`}
    >
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

const inputCls = 'w-full min-h-[40px] rounded-lg border border-[#c9d5da] bg-white px-3 text-[14px] text-slate focus:outline-none focus-visible:outline-2 focus-visible:outline-petrol disabled:bg-paper';

export function Field({ label, hint, error, children, className = '' }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[13px] font-semibold text-deep mb-1">{label}</span>
      {children}
      {hint && !error && <span className="block mt-1 text-[12px] text-muted">{hint}</span>}
      {error && <span className="block mt-1 text-[12px] text-error">{error}</span>}
    </label>
  );
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${inputCls} ${p.className ?? ''}`} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${inputCls} ${p.className ?? ''}`} />;
export const TextArea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea rows={3} {...p} className={`${inputCls} py-2 ${p.className ?? ''}`} />
);

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex items-center gap-2 text-[14px] text-slate cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[#015683]" />
      {label}
    </label>
  );
}

const statusTone: Record<AppointmentStatus, string> = {
  booked: 'bg-mist text-petrol',
  confirmed: 'bg-[#e6f2d9] text-leaf-dark',
  arrived: 'bg-[#fff2cc] text-[#7a5a00]',
  completed: 'bg-[#e8ecef] text-slate',
  cancelled: 'bg-[#fbe4e2] text-error',
  no_show: 'bg-[#fbe4e2] text-error',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${statusTone[status]}`}>{STATUS_LABELS[status]}</span>;
}

export function Modal({ open, onOpenChange, title, children, wide }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate/40" />
        <Dialog.Content aria-describedby={undefined}
          className={`fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-24px)] ${wide ? 'max-w-[760px]' : 'max-w-[520px]'} max-h-[90dvh] overflow-y-auto bg-white rounded-xl border border-line p-5 sm:p-6 shadow-xl`}>
          <div className="flex items-start justify-between gap-4 mb-4">
            <Dialog.Title className="text-[19px] font-semibold text-deep">{title}</Dialog.Title>
            <Dialog.Close className="-mt-1 -mr-1 inline-flex items-center justify-center size-9 rounded-lg text-muted hover:bg-ice" aria-label="Close"><X className="size-5" /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return <p role="alert" className="text-[14px] text-error">{error instanceof Error ? error.message : String(error)}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-[14px] text-muted">{children}</p>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="text-[12px] uppercase tracking-[0.12em] text-muted font-semibold">{label}</p>
      <p className="mt-1 text-[28px] font-semibold text-deep tabular-nums">{value}</p>
      {hint && <p className="text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

export const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
