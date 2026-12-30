"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Household OS shared UI primitives.
 * Thin, semantic wrappers over the design tokens in globals.css — no new
 * visual language. Every control keeps a >=44px touch target, a visible
 * focus ring (global :focus-visible), and an accessible name.
 */

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <button
      type={type}
      className={cn("btn", variant === "primary" && "btn-primary", variant === "secondary" && "btn-secondary", variant === "ghost" && "btn-ghost", variant === "danger" && "btn-danger", className)}
      {...props}
    />
  );
}

/** Icon-only button. The accessible name is mandatory. */
export function IconButton({
  label,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={cn("btn btn-ghost !px-2.5 !py-2 flex-none", className)} {...props}>
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("card p-4 sm:p-5", className)}>{children}</section>;
}

export function PageHeader({ eyebrow, title, description, children }: { eyebrow?: string; title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="text-sm font-medium uppercase tracking-wide text-[var(--muted)]">{eyebrow}</p>}
        <h1 className="text-page-title mt-2 display-serif">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-[var(--muted)]">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function SectionHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-section-title">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-[var(--muted)]">{description}</p>}
      </div>
      {action && <div className="flex flex-none flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, sub, icon, danger, onClick }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; danger?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="card min-h-[44px] min-w-0 p-4 text-left transition-shadow hover:shadow-float">
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--muted)]">{label}</span>
        <span aria-hidden className={danger ? "text-red-600" : "text-[var(--muted)]"}>{icon}</span>
      </span>
      <span className="text-metric mt-2 block text-xl font-semibold tracking-tight sm:text-2xl">{value}</span>
      {sub != null && <span className={cn("mt-1 block text-xs", danger ? "font-medium text-red-600" : "text-[var(--muted)]")}>{sub}</span>}
    </button>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("badge max-w-full truncate", className)}>{children}</span>;
}

export function Avatar({ initials, color, title, size = "md" }: { initials: string; color?: string; title?: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden={!title}
      title={title}
      className={cn("flex flex-none items-center justify-center rounded-full text-[11px] font-bold text-white", size === "sm" ? "h-7 w-7" : "h-9 w-9")}
      style={{ backgroundColor: color || "var(--accent)" }}
    >
      {initials}
    </span>
  );
}

export function EmptyState({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-8 text-center">
      <p className="font-medium">{title}</p>
      {description && <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return <div aria-hidden className={cn("card h-28 animate-pulse bg-black/5 p-6 dark:bg-white/5", className)} />;
}

export function LoadingState({ label = "Loading your household…" }: { label?: string }) {
  return (
    <div className="space-y-4" aria-busy="true" role="status">
      <span className="sr-only">{label}</span>
      {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
    </div>
  );
}

/** Label + control + optional helper/error, with implicit label association. */
export function FormField({ label, htmlFor, hint, error, children }: { label: string; htmlFor?: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-semibold text-[var(--muted)]">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-[var(--muted)]">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
