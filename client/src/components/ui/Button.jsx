const variants = {
  primary: 'bg-primary-500 text-primary-950 hover:bg-primary-400 active:bg-primary-600',
  secondary: 'bg-gray-200/70 text-gray-900 hover:bg-gray-200 active:bg-gray-300',
  danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800',
  outline: 'bg-white border border-gray-300 text-gray-900 hover:border-gray-500 active:bg-gray-100',
  ghost: 'text-gray-700 hover:bg-gray-100 hover:text-gray-950 active:bg-gray-200',
};

const sizes = {
  sm: 'min-h-[40px] px-4 text-sm',
  md: 'min-h-[44px] px-5 text-[15px]',
  lg: 'min-h-[52px] px-7 text-base',
};

export default function Button({ children, variant = 'primary', size = 'md', className = '', disabled, ...props }) {
  return (
    <button
      className={`inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-semibold rounded-full transition-[background-color,border-color,color,transform] duration-200 ease-out-expo select-none active:scale-[0.97] disabled:active:scale-100 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
