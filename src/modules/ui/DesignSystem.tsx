import * as React from 'react';

// Unified Corporate Design System Elements

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
}

export function Card({ children, className = '', ...props }: CardProps) {
  return (
    <div 
      className={`bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-150 dark:border-slate-800 p-6 shadow-sm transition-all hover:border-slate-300 dark:hover:border-slate-700 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  isLoading?: boolean;
}

export function Button({ 
  children, 
  variant = 'primary', 
  isLoading = false, 
  className = '', 
  disabled, 
  ...props 
}: ButtonProps) {
  const baseStyle = "px-6 py-3.5 rounded-2xl text-xs font-black transition-all duration-250 cursor-pointer active:scale-95 disabled:scale-100 disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm font-sans";
  
  const variants = {
    primary: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-100 dark:shadow-none",
    secondary: "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-300",
    danger: "bg-rose-500 hover:bg-rose-600 text-white shadow-rose-100 dark:shadow-none",
    ghost: "bg-transparent hover:bg-slate-50 text-slate-600 dark:hover:bg-slate-800 dark:text-slate-400"
  };

  return (
    <button 
      disabled={disabled || isLoading}
      className={`${baseStyle} ${variants[variant]} ${className}`}
      {...props}
    >
      {isLoading && (
        <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full" />
      )}
      {children}
    </button>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export function Input({ 
  label, 
  className = '', 
  id, 
  ...props 
}: InputProps) {
  const inputId = id || React.useId();
  return (
    <div className="space-y-2">
      {label && (
        <label 
          htmlFor={inputId}
          className="block text-xs font-black text-slate-600 dark:text-slate-400"
        >
          {label}
        </label>
      )}
      <input 
        id={inputId}
        className={`w-full px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-800 rounded-2.5xl font-bold text-sm text-slate-800 dark:text-white transition-all focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-600 ${className}`}
        {...props}
      />
    </div>
  );
}
