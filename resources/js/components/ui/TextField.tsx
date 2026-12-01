import { Eye, EyeOff } from 'lucide-react';
import { type InputHTMLAttributes, useId, useState } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
    label: string;
    error?: string;
    hint?: string;
};

/**
 * Labelled input with optional hint and error, linked for screen readers.
 * 16px text so iOS doesn't zoom in on focus; 48px tall for touch.
 * type="password" gets a show/hide toggle.
 */
export function TextField({ label, error, hint, type = 'text', className = '', ...input }: Props) {
    const id = useId();
    const [visible, setVisible] = useState(false);
    const isPassword = type === 'password';
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;

    return (
        <div className={className}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-extrabold">
                {label}
            </label>
            <div className="relative">
                <input
                    id={id}
                    type={isPassword && visible ? 'text' : type}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy}
                    className={`h-12 w-full border bg-surface-inset px-4 text-base font-semibold text-fg ${isPassword ? 'pr-12' : ''} ${error ? 'border-accent' : 'border-transparent'}`}
                    {...input}
                />
                {isPassword && (
                    <button
                        type="button"
                        onClick={() => setVisible((value) => !value)}
                        aria-pressed={visible}
                        aria-label={visible ? 'Hide password' : 'Show password'}
                        className="absolute top-0 right-0 flex size-12 items-center justify-center text-fg-secondary hover:text-fg"
                    >
                        {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                    </button>
                )}
            </div>
            {hint && (
                <p id={`${id}-hint`} className="mt-1.5 text-xs text-fg-secondary">
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${id}-error`} className="mt-1.5 text-sm font-semibold text-accent">
                    {error}
                </p>
            )}
        </div>
    );
}
