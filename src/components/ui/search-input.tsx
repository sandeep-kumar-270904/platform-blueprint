import * as React from "react";
import { Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "onChange"> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  onSubmitSearch?: () => void;
  isLoading?: boolean;
  size?: "sm" | "md" | "lg";
  containerClassName?: string;
}

const SIZE_CLASSES = {
  sm: "h-8 text-xs",
  md: "h-9 text-sm",
  lg: "h-11 text-base md:text-sm",
};

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onChange,
      onClear,
      onSubmitSearch,
      isLoading = false,
      size = "md",
      placeholder = "Search...",
      disabled = false,
      className,
      containerClassName,
      "aria-label": ariaLabel,
      onKeyDown,
      ...props
    },
    ref,
  ) => {
    const handleClear = () => {
      onChange("");
      onClear?.();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && onSubmitSearch) {
        onSubmitSearch();
      } else if (e.key === "Escape" && value) {
        e.stopPropagation();
        handleClear();
      }
      onKeyDown?.(e);
    };

    return (
      <div
        className={cn(
          "relative flex items-center w-full rounded-lg border border-input bg-surface focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1 transition-shadow",
          disabled && "opacity-50 pointer-events-none",
          containerClassName,
        )}
      >
        <Search className="h-4 w-4 text-muted-foreground ml-3 shrink-0" aria-hidden="true" />
        <input
          ref={ref}
          type="search"
          role="searchbox"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabel || placeholder}
          className={cn(
            "w-full bg-transparent px-2.5 text-foreground placeholder:text-muted-foreground outline-none [&::-webkit-search-cancel-button]:appearance-none",
            SIZE_CLASSES[size],
            value ? "pr-9" : "pr-3",
            className,
          )}
          {...props}
        />
        {isLoading ? (
          <Loader2
            className="h-4 w-4 animate-spin motion-reduce:animate-none text-muted-foreground mr-3 shrink-0"
            aria-hidden="true"
          />
        ) : (
          value &&
          !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )
        )}
      </div>
    );
  },
);
SearchInput.displayName = "SearchInput";
