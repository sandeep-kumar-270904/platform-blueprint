import React, { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, X } from "lucide-react";

interface TagChipInputProps {
  id?: string;
  label?: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  maxItems?: number;
  helperText?: string;
}

export const TagChipInput: React.FC<TagChipInputProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder = "Type and press Enter...",
  suggestions = [],
  maxItems = 30,
  helperText,
}) => {
  const [draft, setDraft] = useState("");
  const [dupNotice, setDupNotice] = useState("");

  const addValue = (raw: string) => {
    const clean = raw.trim().slice(0, 60);
    if (!clean) return;
    if (value.length >= maxItems) {
      setDupNotice(`Maximum ${maxItems} entries allowed.`);
      return;
    }
    const exists = value.some((item) => item.toLowerCase() === clean.toLowerCase());
    if (exists) {
      setDupNotice(`"${clean}" is already added.`);
      return;
    }
    setDupNotice("");
    onChange([...value, clean]);
    setDraft("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addValue(draft);
    }
  };

  const removeItem = (idx: number) => {
    setDupNotice("");
    onChange(value.filter((_, i) => i !== idx));
  };

  const remainingSuggestions = suggestions.filter(
    (s) => !value.some((v) => v.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className="space-y-2">
      {label && (
        <label htmlFor={id} className="text-sm font-medium leading-none">
          {label}
        </label>
      )}
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (dupNotice) setDupNotice("");
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => addValue(draft)}
          disabled={!draft.trim()}
          aria-label={label ? `Add to ${label}` : "Add item"}
          className="h-10 px-3 shrink-0"
        >
          <Plus className="h-4 w-4 mr-1" />
          Add
        </Button>
      </div>

      {dupNotice && (
        <p role="status" className="text-xs text-amber-600 dark:text-amber-400">
          {dupNotice}
        </p>
      )}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {value.map((item, idx) => (
            <Badge
              key={`${item.toLowerCase()}-${idx}`}
              variant="secondary"
              className="gap-1 pl-2.5 pr-1.5 py-1 text-xs font-medium"
            >
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => removeItem(idx)}
                className="rounded-full p-0.5 hover:bg-background/60 transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {remainingSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] text-muted-foreground mr-0.5">Suggestions:</span>
          {remainingSuggestions.slice(0, 8).map((sug) => (
            <button
              key={sug}
              type="button"
              onClick={() => addValue(sug)}
              className="text-[11px] px-2 py-0.5 rounded-full border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
            >
              + {sug}
            </button>
          ))}
        </div>
      )}

      {helperText && <p className="text-xs text-muted-foreground">{helperText}</p>}
    </div>
  );
};
