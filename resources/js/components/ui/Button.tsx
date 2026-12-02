import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';

type Variant = 'primary' | 'outline' | 'ghost';
type Size = 'md' | 'lg';

const base =
    'inline-flex items-center justify-center gap-2 font-extrabold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50';

const variants: Record<Variant, string> = {
    // Measured: #fad318 fill, black 15px/800 text, square corners.
    primary: 'bg-accent text-on-accent hover:brightness-95',
    outline: 'border border-fg text-fg hover:bg-fg/10',
    ghost: 'text-accent hover:underline',
};

const sizes: Record<Size, string> = {
    md: 'h-[35px] px-[10px] text-button', // desktop size from the reference
    lg: 'h-11 px-4 text-button', // 44px touch target
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra = ''): string {
    return [base, variants[variant], variant === 'ghost' ? '' : sizes[size], extra].join(' ');
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; children: ReactNode };

export function Button({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }: Props) {
    return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
    to,
    variant = 'primary',
    size = 'md',
    className = '',
    children,
    'aria-label': ariaLabel,
}: {
    to: string;
    'aria-label'?: string;
    variant?: Variant;
    size?: Size;
    className?: string;
    children: ReactNode;
}) {
    return (
        <Link to={to} aria-label={ariaLabel} className={buttonClass(variant, size, className)}>
            {children}
        </Link>
    );
}
